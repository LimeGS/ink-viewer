"""The few operating-system calls that differ between POSIX (macOS, Linux) and Windows.

Everything else in the viewer is plain pathlib, sockets and the standard HTTP server, which behave
the same on all three. Keep platform checks here so the rest of the code stays free of them.
"""

import os
import subprocess
import time

WINDOWS = os.name == "nt"

if WINDOWS:  # pragma: no cover - exercised by the Windows CI job
    import msvcrt
else:
    import fcntl


def lock_exclusive(stream):
    """Block until this process holds the exclusive lock on an open lock file."""
    if WINDOWS:  # pragma: no cover
        # msvcrt locks a byte range from the current position; always lock byte 0. LK_LOCK gives up
        # after about 10 seconds, so poll the non-blocking form to wait as long as flock does.
        stream.seek(0)
        while True:
            try:
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
                return
            except OSError:
                time.sleep(0.05)
    fcntl.flock(stream, fcntl.LOCK_EX)


def unlock(stream):
    if WINDOWS:  # pragma: no cover
        stream.seek(0)
        msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
        return
    fcntl.flock(stream, fcntl.LOCK_UN)


def fsync_directory(path):
    """Flush a directory entry to disk after a rename.

    Windows cannot open a directory as a file, and NTFS journals renames itself, so this is a
    no-op there.
    """
    if WINDOWS:  # pragma: no cover
        return
    descriptor = os.open(path, os.O_RDONLY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def pid_alive(pid):
    """True if a process with this id exists.

    Never use os.kill(pid, 0) for this on Windows: there any signal other than CTRL_C_EVENT or
    CTRL_BREAK_EVENT terminates the process.
    """
    if WINDOWS:  # pragma: no cover
        import ctypes

        kernel32 = ctypes.windll.kernel32
        process_query_limited_information, still_active, access_denied = 0x1000, 259, 5
        handle = kernel32.OpenProcess(process_query_limited_information, False, int(pid))
        if not handle:
            return kernel32.GetLastError() == access_denied
        try:
            code = ctypes.c_ulong()
            return bool(kernel32.GetExitCodeProcess(handle, ctypes.byref(code))) and (
                code.value == still_active
            )
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def detached_process_options():
    """Popen keyword arguments that start a server outside this console's signal group."""
    if WINDOWS:  # pragma: no cover
        return {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
    return {"start_new_session": True}
