"""
Standalone subprocess entry point for embedding classification. Invoked via
subprocess.run() from embeddings.py's _classify_text_combined() — never imported into
the main server process.

Running the model in its own short-lived process (instead of loading it once and
caching it in the main process) means the OS reclaims its entire memory — torch, the
model weights, everything — unconditionally when the process exits. That replaced an
in-process load-once/idle-unload design (see git history) that turned out unreliable
under real traffic: freeing the model's Python references only let glibc reuse that
memory internally, and malloc_trim(0) could only hand back whatever happened to be one
contiguous block at the top of the heap — under live request traffic, the model's freed
memory ended up scattered among unrelated live allocations instead (confirmed live:
RSS stayed completely flat across an unload that logged as having fired correctly).
A fresh OS process has no such ambiguity. The cost is reloading the model from the
local cache on every call (a few seconds); acceptable since classification already runs
in the background, off the request/response path.

Reads the post/review text as raw bytes on stdin (not argv, to avoid shell-length/
encoding issues with long or unicode content) and writes a single JSON line to stdout:
{"interests": [...], "category": "..."}.
"""
import json
import sys

from api.services.embeddings import _encode, _interests_from_embedding, _category_from_embedding


def main():
    text = sys.stdin.buffer.read().decode('utf-8')
    text_emb = _encode(text)
    result = {
        'interests': _interests_from_embedding(text_emb),
        'category': _category_from_embedding(text_emb),
    }
    sys.stdout.write(json.dumps(result))


if __name__ == '__main__':
    main()
