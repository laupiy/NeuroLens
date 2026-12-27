from collections import Counter, defaultdict

import numpy as np

from . import detector

MIN_TRACK_FRAMES = 5  # tracks seen less often are mostly flickering weak detections, not new objects


class TrackSession:
    """ByteTrack state of one video or webcam session, so IDs never mix between sessions."""

    def __init__(self):
        self._tracker = detector.new_tracker()
        self._votes: dict[int, Counter] = defaultdict(Counter)

    def update(self, image: np.ndarray) -> list[dict]:
        boxes = detector.track(image, self._tracker)
        for box in boxes:
            self._votes[box["track_id"]][box["label"]] += 1
        return boxes

    def unique(self) -> dict[str, int]:
        """Unique objects per class; an object whose class flickers counts once, as its most frequent class."""
        return dict(
            Counter(
                votes.most_common(1)[0][0]
                for votes in self._votes.values()
                if votes.total() >= MIN_TRACK_FRAMES
            )
        )
