"""First-in, first-out furniture jobs on one GPU: one worker thread runs them in upload order.

Uploads are accepted while another job runs; only the queue's length is limited. The queue
lives in memory: jobs left unfinished by a restart are reported as interrupted by the API.
"""
from collections import deque
import logging
import threading

LOG = logging.getLogger("uvicorn.error")


class QueueFull(Exception):
    """The queue already holds its limit of waiting jobs."""


class JobQueue:
    def __init__(self, process, limit=20):
        self._process, self.limit = process, limit
        self._waiting, self._running = deque(), None
        self._condition = threading.Condition()
        self._worker = None
        self._stopped = False

    def submit(self, job, directory, image):
        """Queue a job; returns its place (0 = runs now, n = n jobs ahead). Raises QueueFull."""
        with self._condition:
            if len(self._waiting) >= self.limit:
                raise QueueFull
            self._waiting.append((job, directory, image))
            position = len(self._waiting) - (0 if self._running else 1)
            if self._worker is None:
                self._worker = threading.Thread(target=self._run, name="furniture-jobs", daemon=True)
                self._worker.start()
            self._condition.notify_all()
            return position

    def position(self, job_id):
        """0 while running, n for the n-th waiting job, None when not in the queue."""
        with self._condition:
            if self._running == job_id:
                return 0
            for index, (job, _, _) in enumerate(self._waiting):
                if job["job_id"] == job_id:
                    return index + 1
            return None

    @property
    def running(self):
        with self._condition:
            return self._running

    @property
    def waiting(self):
        with self._condition:
            return len(self._waiting)

    def drain(self, timeout):
        """Wait until nothing runs or waits (tests); False on timeout."""
        with self._condition:
            return self._condition.wait_for(lambda: not self._waiting and self._running is None, timeout)

    def stop(self):
        with self._condition:
            self._stopped = True
            self._waiting.clear()
            self._condition.notify_all()

    def _run(self):
        while True:
            with self._condition:
                self._condition.wait_for(lambda: self._waiting or self._stopped)
                if self._stopped:
                    return
                job, directory, image = self._waiting.popleft()
                self._running = job["job_id"]
            try:
                self._process(job, directory, image)
            except Exception:  # one job's failure (even writing its record) never stops the queue
                LOG.exception("[queue %s] job failed outside its own error handling", job.get("job_id"))
            finally:
                with self._condition:
                    self._running = None
                    self._condition.notify_all()
