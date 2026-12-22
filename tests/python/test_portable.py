import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

from ink_viewer import portable


class PortableTest(unittest.TestCase):
    def test_lock_excludes_a_second_holder_until_unlocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".annotation.lock"
            events = []
            with path.open("a+b") as first:
                portable.lock_exclusive(first)

                def second():
                    with path.open("a+b") as stream:
                        portable.lock_exclusive(stream)
                        events.append("second")
                        portable.unlock(stream)

                worker = threading.Thread(target=second)
                worker.start()
                time.sleep(0.3)
                events.append("first")
                portable.unlock(first)
                worker.join(10)
            self.assertFalse(worker.is_alive())
            self.assertEqual(events, ["first", "second"])

    def test_fsync_directory_accepts_a_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            portable.fsync_directory(tmp)

    def test_pid_alive_does_not_harm_the_process(self):
        child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
        try:
            self.assertTrue(portable.pid_alive(child.pid))
            self.assertTrue(portable.pid_alive(child.pid))
            self.assertIsNone(child.poll())
        finally:
            child.kill()
            child.wait()
        self.assertFalse(portable.pid_alive(child.pid))

    def test_detached_process_options_fit_popen(self):
        options = portable.detached_process_options()
        child = subprocess.Popen([sys.executable, "-c", "pass"], **options)
        self.assertEqual(child.wait(10), 0)


if __name__ == "__main__":
    unittest.main()
