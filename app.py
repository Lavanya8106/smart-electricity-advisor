import os
import sqlite3

from flask import Flask, jsonify, request, render_template

from advisor import analyze

app = Flask(__name__)

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "database.db")


# ---------- Database helpers ----------

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create tables (first run only) and add sample data."""
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS rooms (
            id   INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            type TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS appliances (
            id     INTEGER PRIMARY KEY AUTOINCREMENT,
            name   TEXT NOT NULL,
            room   TEXT NOT NULL,
            power  REAL NOT NULL,
            hours  REAL NOT NULL,
            status TEXT NOT NULL
        );
    """)

    if conn.execute("SELECT COUNT(*) FROM rooms").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO rooms (name, type) VALUES (?, ?)",
            [("Classroom 101", "Classroom"),
             ("Computer Lab", "Laboratory"),
             ("Hostel Block A", "Hostel")],
        )
        conn.executemany(
            "INSERT INTO appliances (name, room, power, hours, status) VALUES (?, ?, ?, ?, ?)",
            [("Fan", "Classroom 101", 75, 8, "ON"),
             ("Tube Light", "Classroom 101", 40, 6, "ON"),
             ("Computer", "Computer Lab", 200, 9, "ON"),
             ("AC", "Hostel Block A", 1500, 10, "ON")],
        )
    conn.commit()
    conn.close()


# ---------- Pages ----------

@app.route("/")
def home():
    return render_template("index.html")


# ---------- API ----------

@app.route("/api/summary")
def summary():
    """Everything the dashboard needs, in one call."""
    conn = get_db()
    rooms = [dict(r) for r in conn.execute("SELECT * FROM rooms ORDER BY id")]
    appliances = [dict(a) for a in conn.execute("SELECT * FROM appliances ORDER BY id")]
    conn.close()
    return jsonify(analyze(rooms, appliances))


@app.route("/api/rooms", methods=["POST"])
def add_room():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    room_type = str(data.get("type", "")).strip()

    if not name:
        return jsonify(error="Please enter a room name."), 400
    if not room_type:
        return jsonify(error="Please choose a room type."), 400

    conn = get_db()
    try:
        conn.execute("INSERT INTO rooms (name, type) VALUES (?, ?)", (name, room_type))
        conn.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="This room already exists."), 400
    finally:
        conn.close()

    return jsonify(message="Room added"), 201


@app.route("/api/appliances", methods=["POST"])
def add_appliance():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    room = str(data.get("room", "")).strip()
    status = str(data.get("status", "ON")).upper()

    try:
        power = float(data.get("power"))
        hours = float(data.get("hours"))
    except (TypeError, ValueError):
        return jsonify(error="Power and hours must be numbers."), 400

    if not name:
        return jsonify(error="Please enter an appliance name."), 400
    if power <= 0:
        return jsonify(error="Please enter a valid power rating."), 400
    if hours < 0 or hours > 24:
        return jsonify(error="Usage hours must be between 0 and 24."), 400
    if status not in ("ON", "OFF"):
        return jsonify(error="Status must be ON or OFF."), 400

    conn = get_db()
    if not conn.execute("SELECT 1 FROM rooms WHERE name = ?", (room,)).fetchone():
        conn.close()
        return jsonify(error="Please select a valid room."), 400

    conn.execute(
        "INSERT INTO appliances (name, room, power, hours, status) VALUES (?, ?, ?, ?, ?)",
        (name, room, power, hours, status),
    )
    conn.commit()
    conn.close()
    return jsonify(message="Appliance added"), 201


@app.route("/api/appliances/<int:appliance_id>/toggle", methods=["PATCH"])
def toggle_appliance(appliance_id):
    conn = get_db()
    conn.execute(
        "UPDATE appliances SET status = CASE WHEN status = 'ON' THEN 'OFF' ELSE 'ON' END WHERE id = ?",
        (appliance_id,),
    )
    conn.commit()
    conn.close()
    return jsonify(message="Status changed")


@app.route("/api/appliances/<int:appliance_id>", methods=["DELETE"])
def delete_appliance(appliance_id):
    conn = get_db()
    conn.execute("DELETE FROM appliances WHERE id = ?", (appliance_id,))
    conn.commit()
    conn.close()
    return jsonify(message="Appliance deleted")


init_db()

if __name__ == "__main__":
    app.run(debug=True)
