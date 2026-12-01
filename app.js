// ==========================================
// SMART ELECTRICITY USAGE ADVISOR
// Front end - talks to the Flask backend
// ==========================================


// 1. Helper: send a request to the backend
async function api(url, method = "GET", body = null) {

    const options = {
        method: method,
        headers: { "Content-Type": "application/json" }
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong");
    }

    return data;
}


// 2. Helper: create a table cell
function makeCell(text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    return cell;
}


// 3. Helper: create a status badge
function makeBadge(text, cssClass) {
    const badge = document.createElement("span");
    badge.className = "status " + cssClass;
    badge.textContent = text;
    return badge;
}


// 4. Display current date
function displayDate() {
    document.getElementById("currentDate").textContent =
        new Date().toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });
}


// 5. Load everything from the backend and redraw the page
async function loadDashboard() {

    try {
        const data = await api("/api/summary");

        showCards(data);
        showChart(data.rooms);
        showMessages("alertList", data.alerts, "alert", "No alerts. Everything looks fine!");
        showMessages("recommendationList", data.recommendations, "recommendation");
        showRooms(data.rooms);
        showAppliances(data.appliances);
        fillRoomDropdown(data.rooms);

    } catch (error) {
        alert("Could not load data. Is the Flask server running?");
        console.error(error);
    }
}


// 6. Summary cards
function showCards(data) {

    document.getElementById("totalEnergy").textContent =
        data.total_energy.toFixed(2) + " kWh";

    document.getElementById("totalBill").textContent =
        "₹ " + data.daily_bill.toFixed(2);

    document.getElementById("monthlyBill").textContent =
        "₹ " + data.monthly_bill.toFixed(0);

    document.getElementById("activeAppliances").textContent =
        data.active_appliances;

    document.getElementById("totalAppliances").textContent =
        data.total_appliances;
}


// 7. Bar chart (room-wise consumption)
function showChart(rooms) {

    const chart = document.getElementById("barChart");
    chart.innerHTML = "";

    const maxEnergy = Math.max(...rooms.map(r => r.energy), 0.1);

    rooms.forEach(room => {

        const item = document.createElement("div");
        item.className = "bar-item";

        const value = document.createElement("span");
        value.textContent = room.energy.toFixed(2);

        const bar = document.createElement("div");
        bar.className = "bar";
        bar.style.height = Math.max((room.energy / maxEnergy) * 130, 4) + "px";

        const label = document.createElement("span");
        label.textContent = room.name;

        item.appendChild(value);
        item.appendChild(bar);
        item.appendChild(label);
        chart.appendChild(item);
    });
}


// 8. Alerts and recommendations
function showMessages(containerId, messages, cssClass, emptyText) {

    const container = document.getElementById(containerId);
    container.innerHTML = "";

    if (messages.length === 0 && emptyText) {
        messages = [emptyText];
        cssClass = "recommendation";
    }

    messages.forEach(text => {
        const box = document.createElement("div");
        box.className = cssClass;
        box.textContent = text;
        container.appendChild(box);
    });
}


// 9. Room table
function showRooms(rooms) {

    const table = document.getElementById("roomTableBody");
    table.innerHTML = "";

    rooms.forEach(room => {

        const row = document.createElement("tr");

        row.appendChild(makeCell(room.name));
        row.appendChild(makeCell(room.type));
        row.appendChild(makeCell(room.energy.toFixed(2) + " kWh"));

        const statusCell = document.createElement("td");
        statusCell.appendChild(
            makeBadge(room.status, room.status === "High Usage" ? "high" : "normal")
        );
        row.appendChild(statusCell);

        table.appendChild(row);
    });
}


// 10. Appliance table
function showAppliances(appliances) {

    const table = document.getElementById("applianceTableBody");
    table.innerHTML = "";

    appliances.forEach(appliance => {

        const row = document.createElement("tr");

        row.appendChild(makeCell(appliance.name));
        row.appendChild(makeCell(appliance.room));
        row.appendChild(makeCell(appliance.power + " W"));
        row.appendChild(makeCell(appliance.hours));
        row.appendChild(makeCell(appliance.energy.toFixed(2) + " kWh"));

        const statusCell = document.createElement("td");
        statusCell.appendChild(
            makeBadge(appliance.status, appliance.status === "ON" ? "normal" : "off")
        );
        row.appendChild(statusCell);

        // Action buttons
        const actionCell = document.createElement("td");

        const toggleBtn = document.createElement("button");
        toggleBtn.className = "btn-small";
        toggleBtn.textContent = appliance.status === "ON" ? "Turn OFF" : "Turn ON";
        toggleBtn.addEventListener("click", () => toggleAppliance(appliance.id));

        const deleteBtn = document.createElement("button");
        deleteBtn.className = "btn-small btn-danger";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", () => deleteAppliance(appliance.id));

        actionCell.appendChild(toggleBtn);
        actionCell.appendChild(deleteBtn);
        row.appendChild(actionCell);

        table.appendChild(row);
    });
}


// 11. Room dropdown inside the appliance form
function fillRoomDropdown(rooms) {

    const dropdown = document.getElementById("applianceRoom");
    const selected = dropdown.value;

    dropdown.innerHTML = "";

    rooms.forEach(room => {
        const option = document.createElement("option");
        option.value = room.name;
        option.textContent = room.name;
        dropdown.appendChild(option);
    });

    if (selected) {
        dropdown.value = selected;
    }
}


// 12. Show / hide forms
function showRoomForm()       { document.getElementById("roomForm").style.display = "block"; }
function hideRoomForm()       { document.getElementById("roomForm").style.display = "none"; }
function showApplianceForm()  { document.getElementById("applianceForm").style.display = "block"; }
function hideApplianceForm()  { document.getElementById("applianceForm").style.display = "none"; }


// 13. Add a room
async function addRoom() {

    const name = document.getElementById("roomName").value.trim();
    const type = document.getElementById("roomType").value;

    try {
        await api("/api/rooms", "POST", { name: name, type: type });

        document.getElementById("roomName").value = "";
        hideRoomForm();
        loadDashboard();

    } catch (error) {
        alert(error.message);
    }
}


// 14. Add an appliance
async function addAppliance() {

    const body = {
        name:   document.getElementById("applianceName").value.trim(),
        room:   document.getElementById("applianceRoom").value,
        power:  document.getElementById("appliancePower").value,
        hours:  document.getElementById("applianceHours").value,
        status: document.getElementById("applianceStatus").value
    };

    try {
        await api("/api/appliances", "POST", body);

        document.getElementById("applianceName").value = "";
        document.getElementById("appliancePower").value = "";
        document.getElementById("applianceHours").value = "";
        hideApplianceForm();
        loadDashboard();

    } catch (error) {
        alert(error.message);
    }
}


// 15. Turn an appliance ON / OFF
async function toggleAppliance(id) {
    try {
        await api("/api/appliances/" + id + "/toggle", "PATCH");
        loadDashboard();
    } catch (error) {
        alert(error.message);
    }
}


// 16. Delete an appliance
async function deleteAppliance(id) {

    if (!confirm("Delete this appliance?")) {
        return;
    }

    try {
        await api("/api/appliances/" + id, "DELETE");
        loadDashboard();
    } catch (error) {
        alert(error.message);
    }
}


// 17. Start when page opens
document.addEventListener("DOMContentLoaded", function () {
    displayDate();
    loadDashboard();
});
