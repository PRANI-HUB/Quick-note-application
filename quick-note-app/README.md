# Quick Notes

A clean, modern, full-stack note-taking web application built with **HTML5, CSS3, JavaScript (Fetch API)** on the frontend and **Python, Flask, and SQLite** on the backend.

## Features

- **Create Notes:** Write and save notes immediately without reloading the page (`Ctrl` + `Enter` shortcut supported).
- **Persistent Storage:** All notes are stored permanently in a local SQLite database (`notes.db`).
- **Newest-First Ordering:** Notes are automatically loaded from the backend and ordered newest first.
- **Edit Notes:** Edit any saved note inline and update the existing database record in place.
- **Delete Notes:** Permanently delete notes with a confirmation modal to prevent accidental removal.
- **Live Search:** Filter notes dynamically by keyword as you type.
- **Responsive Design:** Clean white and light-blue interface tailored for desktop, tablet, and mobile screens.

## Project Structure

```text
quick-note-app/
├── app.py
├── notes.db
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── static/
    ├── style.css
    └── script.js
```

## Setup and Installation

1. Navigate to the project folder:
   ```bash
   cd quick-note-app
   ```

2. (Optional) Create and activate a virtual environment:
   ```bash
   python -m venv venv
   # Windows PowerShell:
   .\venv\Scripts\Activate.ps1
   # macOS / Linux:
   source venv/bin/activate
   ```

3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

## Running the Application

Start the Flask server:

```bash
python app.py
```

Then open your browser and visit:

`http://127.0.0.1:5000`

The SQLite database file (`notes.db`) and `notes` table are created automatically on startup if they do not already exist.

## API Endpoints

- `GET /notes` — Retrieve all saved notes sorted newest first.
- `POST /notes` — Create a new note (`{"text": "..."}`). Rejects empty or whitespace-only notes.
- `PUT /notes/<id>` — Update an existing note (`{"text": "..."}`).
- `DELETE /notes/<id>` — Permanently delete a note by ID.
