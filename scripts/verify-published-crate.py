"""Compare the immutable crates.io package to a locally reviewed Cargo archive."""

import hashlib
import json
import tarfile
from pathlib import Path, PurePosixPath

# Both archives are small dependency-free Cargo packages. Limit memory use and
# never extract registry-provided paths or follow archive links.
MAX_ARCHIVE_BYTES = 5 * 1024 * 1024
PACKAGE_ROOT = "taxfront-core-0.3.0"


def regular_member_path(member: tarfile.TarInfo) -> str | None:
    name = PurePosixPath(member.name)
    if not name.parts or name.is_absolute() or ".." in name.parts or name.parts[0] != PACKAGE_ROOT:
        raise ValueError("Unexpected crate archive path")
    if member.isdir():
        return None
    if not member.isfile() or len(name.parts) < 2:
        raise ValueError("Unexpected crate archive entry type")
    return str(PurePosixPath(*name.parts[1:]))


def archive_files(path: Path) -> dict[str, bytes]:
    if path.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Crate archive exceeds the verification size limit")
    files: dict[str, bytes] = {}
    total_size = 0
    with tarfile.open(path, mode="r:gz") as archive:
        for member in archive:
            relative = regular_member_path(member)
            if relative is None:
                continue
            if relative in files:
                raise ValueError("Duplicate crate archive entry")
            total_size += member.size
            if total_size > MAX_ARCHIVE_BYTES:
                raise ValueError("Uncompressed crate exceeds the verification size limit")
            stream = archive.extractfile(member)
            if stream is None:
                raise ValueError("Unable to read regular crate entry")
            files[relative] = stream.read()
    # Cargo includes commit-specific metadata, which can legitimately differ
    # between a reviewed release PR, squash merge, and the registry archive.
    files.pop(".cargo_vcs_info.json", None)
    return files


def main() -> None:
    # Use fixed project-relative paths, not caller-supplied filesystem paths.
    package_dir = Path(__file__).resolve().parents[1] / "crates" / "tax-core" / "target" / "package"
    reviewed = package_dir / "taxfront-core-0.3.0.crate"
    registry_dir = package_dir / "registry-check"
    published = registry_dir / "published.crate"
    metadata = json.loads((registry_dir / "metadata.json").read_text(encoding="utf-8"))["version"]
    if metadata.get("crate") != "taxfront-core" or metadata.get("num") != "0.3.0":
        raise SystemExit("Unexpected registry release metadata")
    if published.stat().st_size > MAX_ARCHIVE_BYTES:
        raise SystemExit("Registry archive exceeds the verification size limit")
    checksum = hashlib.sha256(published.read_bytes()).hexdigest()
    if checksum != metadata.get("checksum"):
        raise SystemExit("Registry archive checksum mismatch")
    print(f"Registry version: {metadata['num']}; published: {metadata.get('created_at')}; yanked: {metadata.get('yanked')}")
    print(f"Registry archive SHA-256: {checksum}")
    if metadata.get("yanked"):
        raise SystemExit("The existing registry version is yanked")
    reviewed_files = archive_files(reviewed)
    published_files = archive_files(published)
    different = sorted(name for name in reviewed_files.keys() | published_files.keys()
                       if reviewed_files.get(name) != published_files.get(name))
    if different:
        print("Registry source differs from the reviewed release in:")
        for name in different:
            print(f"  {name}")
        raise SystemExit("Existing version is immutable; review the differences before choosing a new version")
    print("Existing taxfront-core@0.3.0 matches the reviewed release package.")


if __name__ == "__main__":
    main()
