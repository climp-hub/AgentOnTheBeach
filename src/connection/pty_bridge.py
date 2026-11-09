#!/usr/bin/env python3
"""
Agent Office on the Beach - Interactive PTY Bridge
Safely bridges a whitelisted child CLI process into an unbuffered pseudo-terminal
with bidirectional stdin/stdout streaming and signal propagation.
Strictly requires direct executable path and argument array; no shell execution.
"""

import sys
import os
import pty
import select
import signal
import fcntl
import termios
import struct

def set_terminal_size(fd, rows=30, cols=240):
    try:
        winsize = struct.pack("HHHH", rows, cols, 0, 0)
        fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize)
    except Exception:
        pass

def main():
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: pty_bridge.py <executable_path> [args...]\n")
        sys.exit(1)

    exec_path = sys.argv[1]
    cmd_args = sys.argv[1:]

    if not os.path.isfile(exec_path) or not os.access(exec_path, os.X_OK):
        # Allow PATH lookup if absolute path not directly executable
        import shutil
        resolved = shutil.which(exec_path)
        if resolved:
            exec_path = resolved
        else:
            sys.stderr.write(f"Error: Executable not found or not executable: {exec_path}\n")
            sys.exit(127)

    master, slave = pty.openpty()
    set_terminal_size(slave, 30, 240)
    set_terminal_size(master, 30, 240)

    pid = os.fork()

    if pid == 0:
        # Child process running inside slave PTY
        try:
            os.close(master)
            os.setsid()
            try:
                fcntl.ioctl(slave, termios.TIOCSCTTY, 0)
            except Exception:
                pass

            os.dup2(slave, 0)
            os.dup2(slave, 1)
            os.dup2(slave, 2)
            if slave > 2:
                os.close(slave)

            # Set standard terminal environment
            os.environ["TERM"] = "xterm-256color"
            os.environ["COLORTERM"] = "truecolor"
            os.environ["FORCE_COLOR"] = "1"

            prog_name = os.path.basename(exec_path)
            exec_argv = [prog_name] + cmd_args[1:]
            os.execv(exec_path, exec_argv)
        except Exception as e:
            sys.stderr.write(f"Failed to exec {exec_path}: {e}\n")
            os._exit(127)
    else:
        # Parent process managing streaming
        os.close(slave)

        def sig_handler(signum, frame):
            try:
                os.kill(pid, signum)
            except ProcessLookupError:
                pass

        signal.signal(signal.SIGTERM, sig_handler)
        signal.signal(signal.SIGINT, sig_handler)

        try:
            stdin_fd = sys.stdin.fileno()
            # Set stdin non-blocking
            orig_flags = fcntl.fcntl(stdin_fd, fcntl.F_GETFL)
            fcntl.fcntl(stdin_fd, fcntl.F_SETFL, orig_flags | os.O_NONBLOCK)
        except Exception:
            stdin_fd = -1

        child_alive = True
        try:
            while child_alive:
                read_fds = [master]
                if stdin_fd >= 0:
                    read_fds.append(stdin_fd)

                try:
                    r, _, _ = select.select(read_fds, [], [], 0.05)
                except (select.error, OSError):
                    break

                for fd in r:
                    if fd == master:
                        try:
                            data = os.read(master, 4096)
                            if not data:
                                child_alive = False
                                break
                            sys.stdout.buffer.write(data)
                            sys.stdout.buffer.flush()
                        except (OSError, IOError):
                            # EIO on master occurs when child closes terminal
                            child_alive = False
                            break
                    elif fd == stdin_fd:
                        try:
                            in_data = os.read(stdin_fd, 4096)
                            if not in_data:
                                stdin_fd = -1
                            else:
                                os.write(master, in_data)
                        except (OSError, IOError):
                            pass

                # Check child status
                res_pid, status = os.waitpid(pid, os.WNOHANG)
                if res_pid == pid:
                    child_alive = False
                    # Flush any remaining master bytes
                    try:
                        while True:
                            r, _, _ = select.select([master], [], [], 0.05)
                            if not r:
                                break
                            data = os.read(master, 4096)
                            if not data:
                                break
                            sys.stdout.buffer.write(data)
                            sys.stdout.buffer.flush()
                    except Exception:
                        pass

                    if os.WIFEXITED(status):
                        sys.exit(os.WEXITSTATUS(status))
                    elif os.WIFSIGNALED(status):
                        sys.exit(128 + os.WTERMSIG(status))
                    else:
                        sys.exit(0)

        finally:
            try:
                os.close(master)
            except Exception:
                pass
            try:
                os.kill(pid, signal.SIGTERM)
                os.waitpid(pid, 0)
            except Exception:
                pass

if __name__ == "__main__":
    main()
