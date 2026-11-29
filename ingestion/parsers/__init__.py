"""Local, free parsers. Each module exposes `parse(path, settings) -> ParseResult`.

Optional libraries are imported lazily; when one is missing the next fallback
is used and a warning is written into the file's passport.
"""
