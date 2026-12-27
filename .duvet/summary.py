"""Summarize advisory citation gaps in a Duvet 0.4.2 snapshot."""

import sys

section = "Unknown section"
gaps = {}
for line in sys.stdin:
    line = line.strip()
    if line.startswith("SECTION: ["):
        section = line.removeprefix("SECTION: [").rpartition("](#")[0]
    elif line.startswith("TEXT[!"):
        roles = line.removeprefix("TEXT[").partition("]")[0].split(",")
        # Duvet can split a sentence into spans with different citations.
        gaps.setdefault(section, set()).update({"implementation", "test"} - set(roles))

print("### Filing citations (advisory)\n")
if not gaps:
    print("No normative text found. Check the snapshot and Duvet configuration.")
for section, missing in gaps.items():
    status = "missing " + ", ".join(sorted(missing)) if missing else "both roles cited"
    print(f"    {section} — {status}")
print("\nReview individual links in the openspec-traceability artifact. Tests run separately.")
