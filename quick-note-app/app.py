from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from flask import Flask, g, jsonify, render_template, request

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "notes.db"

app = Flask(__name__)
app.config["DATABASE"] = str(DATABASE_PATH)


def get_db() -> sqlite3.Connection:
    """Return a per-request SQLite connection with Row factory enabled."""
    if "db" not in g:
        conn = sqlite3.connect(app.config["DATABASE"])
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(_exception: BaseException | None) -> None:
    """Close the SQLite connection at the end of the request."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db() -> None:
    """Create the notes table in notes.db if it does not already exist."""
    with sqlite3.connect(app.config["DATABASE"]) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.commit()


def serialize_note(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite row into a JSON-serializable dictionary."""
    return {
        "id": row["id"],
        "text": row["text"],
        "created_at": row["created_at"],
    }


def validate_note_payload(payload: Any) -> tuple[str | None, tuple[dict[str, str], int] | None]:
    """Validate JSON request payload and return trimmed text or an error response."""
    if not isinstance(payload, dict):
        return None, ({"error": "Request body must be valid JSON."}, 400)

    raw_text = payload.get("text")
    if not isinstance(raw_text, str):
        return None, ({"error": "Note text must be a string."}, 400)

    cleaned_text = raw_text.strip()
    if not cleaned_text:
        return None, ({"error": "Note cannot be empty or whitespace only."}, 400)

    return cleaned_text, None


@app.route("/")
def index() -> str:
    """Render the Quick Notes main dashboard."""
    return render_template("index.html")


@app.route("/notes", methods=["GET"])
def get_notes() -> tuple[Any, int]:
    """Retrieve all saved notes ordered newest first."""
    try:
        db = get_db()
        rows = db.execute(
            "SELECT id, text, created_at FROM notes ORDER BY created_at DESC, id DESC"
        ).fetchall()
        return jsonify([serialize_note(row) for row in rows]), 200
    except sqlite3.Error:
        app.logger.exception("Database error while retrieving notes")
        return jsonify({"error": "Failed to retrieve notes from the database."}), 500


@app.route("/notes", methods=["POST"])
def create_note() -> tuple[Any, int]:
    """Create and persist a new note."""
    payload = request.get_json(silent=True)
    text, error = validate_note_payload(payload)
    if error is not None:
        body, status = error
        return jsonify(body), status

    try:
        db = get_db()
        cursor = db.execute("INSERT INTO notes (text) VALUES (?)", (text,))
        db.commit()
        row = db.execute(
            "SELECT id, text, created_at FROM notes WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
        if row is None:
            return jsonify({"error": "Note was saved but could not be loaded."}), 500
        return jsonify(serialize_note(row)), 201
    except sqlite3.Error:
        app.logger.exception("Database error while creating a note")
        return jsonify({"error": "Failed to save note to the database."}), 500


@app.route("/notes/<int:note_id>", methods=["PUT"])
def update_note(note_id: int) -> tuple[Any, int]:
    """Update an existing note by ID without creating duplicates."""
    payload = request.get_json(silent=True)
    text, error = validate_note_payload(payload)
    if error is not None:
        body, status = error
        return jsonify(body), status

    try:
        db = get_db()
        existing = db.execute("SELECT id FROM notes WHERE id = ?", (note_id,)).fetchone()
        if existing is None:
            return jsonify({"error": "Note not found."}), 404

        db.execute("UPDATE notes SET text = ? WHERE id = ?", (text, note_id))
        db.commit()
        updated = db.execute(
            "SELECT id, text, created_at FROM notes WHERE id = ?",
            (note_id,),
        ).fetchone()
        return jsonify(serialize_note(updated)), 200
    except sqlite3.Error:
        app.logger.exception("Database error while updating note %s", note_id)
        return jsonify({"error": "Failed to update note in the database."}), 500


@app.route("/notes/<int:note_id>", methods=["DELETE"])
def delete_note(note_id: int) -> tuple[Any, int]:
    """Permanently delete a note by ID."""
    try:
        db = get_db()
        existing = db.execute("SELECT id FROM notes WHERE id = ?", (note_id,)).fetchone()
        if existing is None:
            return jsonify({"error": "Note not found."}), 404

        db.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        db.commit()
        return jsonify({"message": "Note deleted successfully.", "id": note_id}), 200
    except sqlite3.Error:
        app.logger.exception("Database error while deleting note %s", note_id)
        return jsonify({"error": "Failed to delete note from the database."}), 500


@app.errorhandler(404)
def handle_not_found(_error: Exception) -> tuple[Any, int]:
    """Return JSON 404 errors for API endpoints."""
    if request.path.startswith("/notes"):
        return jsonify({"error": "Requested note or endpoint was not found."}), 404
    return jsonify({"error": "Page not found."}), 404


@app.errorhandler(405)
def handle_method_not_allowed(_error: Exception) -> tuple[Any, int]:
    """Return JSON 405 errors for unsupported HTTP methods."""
    return jsonify({"error": "Method not allowed for this endpoint."}), 405


init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
