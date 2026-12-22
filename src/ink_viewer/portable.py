"""The few operating-system calls that differ between POSIX (macOS, Linux) and Windows.

Everything else in the viewer is plain pathlib, sockets and the standard HTTP server, which behave
the same on all three. Keep platform checks here so the rest of the code stays free of them.
"""

import glob
import os
import subprocess
import time
from pathlib import Path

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


def link_directory(link, target):
    """Create `link` pointing at the directory `target` (a path relative to link's folder, or absolute).

    Windows only lets administrators and Developer Mode create symlinks; elsewhere fall back to a
    directory junction, which needs no privilege but must point at an absolute path.
    """
    link = Path(link)
    try:
        link.symlink_to(target, target_is_directory=True)
    except OSError:
        if not WINDOWS:
            raise
        import _winapi  # pragma: no cover

        _winapi.CreateJunction(str((link.parent / target).resolve()), str(link))  # pragma: no cover


def is_link(path):
    """True for a symlink, and on Windows also for a directory junction."""
    path = Path(path)
    if path.is_symlink():
        return True
    is_junction = getattr(path, "is_junction", None)  # Python 3.12+
    if WINDOWS and is_junction is not None:  # pragma: no cover
        return is_junction()
    if WINDOWS:  # pragma: no cover
        try:
            return bool(os.readlink(path))
        except (OSError, ValueError):
            return False
    return False


def replace_link(new, target):
    """Make `target` the directory link `new`, replacing whatever link `target` was.

    POSIX renames over the old link atomically. Windows cannot rename onto an existing directory
    entry, so it removes the old link first; callers hold the annotation lock, so readers in this
    server never observe the gap.
    """
    if WINDOWS and is_link(target):  # pragma: no cover
        os.rmdir(target) if os.path.isdir(target) else os.unlink(target)
    os.replace(new, target)


def recover_link(target, prefix):
    """Finish a link swap that a crash interrupted (Windows only).

    replace_link on Windows removes the old link before renaming the new one into place. If the
    process dies in between, the new link is left beside the target as `prefix + name + "-..."`:
    promote the newest one so the alias again points at a complete generation.
    """
    target = Path(target)
    if not WINDOWS or os.path.lexists(target):
        return
    pattern = glob.escape(prefix + target.name) + "-*"  # pragma: no cover
    pending = sorted(
        target.parent.glob(pattern), key=lambda p: p.lstat().st_mtime_ns
    )  # pragma: no cover
    if pending:  # pragma: no cover
        os.replace(pending[-1], target)


def remove_link(path):
    if WINDOWS and os.path.isdir(path):  # pragma: no cover
        os.rmdir(path)  # removes the link or junction itself, never the directory it points to
    else:
        os.unlink(path)


def detached_process_options():
    """Popen keyword arguments that start a server outside this console's signal group."""
    if WINDOWS:  # pragma: no cover
        return {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
    return {"start_new_session": True}
