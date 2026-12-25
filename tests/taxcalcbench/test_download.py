"""Exercise the fixture downloader without a network connection."""

import hashlib
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import call, patch
from urllib.error import HTTPError

import fixtures

URL = "https://raw.githubusercontent.com/example/fixture"
DATA = b"pinned fixture"
DIGEST = hashlib.sha256(DATA).hexdigest()


def unavailable():
    return HTTPError(URL, 503, "Backend.max_conn reached", {}, None)


class DownloadTest(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.path = Path(folder) / "fixture"
        self.request = self.enterContext(patch.object(fixtures, "urlopen"))
        self.sleep = self.enterContext(patch.object(fixtures.time, "sleep"))

    def test_recovers_after_three_503s_and_reuses_verified_cache(self):
        self.request.side_effect = [unavailable(), unavailable(), unavailable(), BytesIO(DATA)]
        fixtures.download(URL, self.path, DIGEST)
        fixtures.download(URL, self.path, DIGEST)
        self.assertEqual(self.request.call_count, 4)
        self.assertEqual(self.path.read_bytes(), DATA)
        self.assertEqual(self.sleep.call_args_list, [call(1), call(2), call(4)])

    def test_outage_eventually_fails_without_writing(self):
        self.request.side_effect = [unavailable() for _ in range(6)]
        with self.assertRaises(HTTPError):
            fixtures.download(URL, self.path, DIGEST)
        self.assertEqual(self.request.call_count, 6)
        self.assertFalse(self.path.exists())

    def test_permanent_error_fails_immediately(self):
        self.request.side_effect = HTTPError(URL, 404, "Not Found", {}, None)
        with self.assertRaises(HTTPError):
            fixtures.download(URL, self.path, DIGEST)
        self.sleep.assert_not_called()

    def test_modified_input_is_never_cached_or_retried(self):
        self.request.return_value = BytesIO(b"modified")
        with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
            fixtures.download(URL, self.path, DIGEST)
        self.sleep.assert_not_called()
        self.assertFalse(self.path.exists())
