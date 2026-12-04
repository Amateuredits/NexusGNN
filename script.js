/* ================= VIEW NAVIGATION ================= */
let globalDatabase = null;

// Fetch JSON data when the page loads
window.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('database.json');
        if (!response.ok) throw new Error("HTTP error " + response.status);
        globalDatabase = await response.json();
        console.log("Database loaded successfully:", globalDatabase);
    } catch (error) {
        console.error("Failed to load database.json. Make sure you are running a local web server (e.g., Python HTTP server or Live Server) and not opening the file directly via file:// protocol.", error);
        alert("Warning: Could not load database.json. Please run this app via a local web server (like VS Code Live Server) to allow JSON fetching.");
    }
});

function launchDashboard() {
    if (!globalDatabase) {
        alert("Database is still loading or failed to load. Please check console.");
        return;
    }
    
    document.getElementById('landing-view').classList.remove('active');
    setTimeout(() => {
        document.getElementById('landing-view').style.display = 'none';
        
        const dashboard = document.getElementById('dashboard-view');
        dashboard.style.display = 'flex';
        // Force reflow
        void dashboard.offsetWidth;
        dashboard.classList.add('active');
        
        // Initialize Dashboard Components using the fetched JSON
        initDashboard(globalDatabase);
    }, 400); // Wait for fade out
}

function exitDashboard() {
    document.getElementById('dashboard-view').classList.remove('active');
    setTimeout(() => {
        document.getElementById('dashboard-view').style.display = 'none';
        
        const landing = document.getElementById('landing-view');
        landing.style.display = 'block';
        void landing.offsetWidth;
        landing.classList.add('active');
        
        cancelAnimationFrame(animationId); // Stop canvas animation
    }, 400);
}

function switchTab(tabId, element) {
    document.querySelectorAll('.nav-link').forEach(el => el.classList.remove('active'));
    element.classList.add('active');

    document.getElementById('current-tab-title').innerText = element.innerText.replace(/[0-9]/g, '').trim();

    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');

    if (tabId === 'graph') {
        startGraphAnimation();
    } else {
        cancelAnimationFrame(animationId);
    }
}

/* ================= DATA POPULATION ================= */
function initDashboard(data) {
    // Populate Table
    const tbody = document.getElementById('live-transactions');
    tbody.innerHTML = '';
    data.transactions.forEach(tx => {
        const tr = document.createElement('tr');
        const badgeClass = tx.risk ? 'status-flag' : 'status-clear';
        const statusText = tx.risk ? 'Flagged (GNN)' : 'Cleared';
        
        tr.innerHTML = `
            <td style="font-family: monospace; color: #475569;">${tx.id}</td>
            <td>${tx.src}</td>
            <td>${tx.tgt}</td>
            <td>${tx.vol}</td>
            <td style="color: ${tx.risk ? '#ef4444' : '#10b981'}; font-weight: 700;">${tx.score}</td>
            <td><span class="status-badge ${badgeClass}">${statusText}</span></td>
        `;
        tbody.appendChild(tr);
    });

    // Populate Alerts
    const alertFeed = document.getElementById('alert-feed');
    alertFeed.innerHTML = '';
    data.alerts.forEach(alert => {
        const div = document.createElement('div');
        div.className = 'alert-card';
        div.innerHTML = `
            <div class="alert-header">
                <span class="alert-title">⚠ ${alert.title}</span>
                <span class="alert-time">${alert.time}</span>
            </div>
            <div class="alert-body">${alert.body}</div>
            <div class="alert-meta">${alert.meta}</div>
        `;
        alertFeed.appendChild(div);
    });
    
    // Update badge count
    document.querySelector('.badge-alert').innerText = data.alerts.length;
}

/* ================= GRAPH VISUALIZATION (CANVAS) ================= */
let animationId;
let particles = [];

const colors = {
    user: '#3b82f6',   // Blue
    ip: '#8b5cf6',     // Purple
    device: '#10b981', // Green
    edgeNormal: '#cbd5e1',
    edgeRisk: '#ef4444' // Red
};

function setupGraphData() {
    particles = [];
    if(!globalDatabase) return;
    
    globalDatabase.graph.edges.forEach(edge => {
        particles.push({
            edge: edge,
            progress: Math.random(),
            speed: edge.risk ? 0.008 : 0.004 // Faster on risk paths
        });
    });
}

function drawGraph() {
    const canvas = document.getElementById('gnnCanvas');
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    if(!globalDatabase || !globalDatabase.graph) return;
    
    const nodes = globalDatabase.graph.nodes;
    const edges = globalDatabase.graph.edges;

    // 1. Draw Edges
    edges.forEach(edge => {
        // Find node objects by ID
        const start = nodes.find(n => n.id === edge.source);
        const end = nodes.find(n => n.id === edge.target);
        if(!start || !end) return;
        
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        
        if (edge.risk) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
            ctx.lineWidth = 3;
            ctx.shadowColor = colors.edgeRisk;
            ctx.shadowBlur = 10;
        } else {
            ctx.strokeStyle = colors.edgeNormal;
            ctx.lineWidth = 2;
            ctx.shadowBlur = 0;
        }
        ctx.stroke();
        ctx.shadowBlur = 0; // Reset
    });

    // 2. Draw Moving Particles (Data Flow)
    particles.forEach(p => {
        const start = nodes.find(n => n.id === p.edge.source);
        const end = nodes.find(n => n.id === p.edge.target);
        if(!start || !end) return;
        
        p.progress += p.speed;
        if (p.progress > 1) p.progress = 0;
        
        const currX = start.x + (end.x - start.x) * p.progress;
        const currY = start.y + (end.y - start.y) * p.progress;
        
        ctx.beginPath();
        ctx.arc(currX, currY, p.edge.risk ? 5 : 3, 0, 2 * Math.PI);
        ctx.fillStyle = p.edge.risk ? '#fca5a5' : '#94a3b8';
        ctx.fill();
        
        if (p.edge.risk) {
            ctx.shadowColor = colors.edgeRisk;
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    });

    // 3. Draw Nodes
    nodes.forEach(node => {
        ctx.beginPath();
        ctx.arc(node.x, node.y, 18, 0, 2 * Math.PI);
        ctx.fillStyle = colors[node.type];
        
        ctx.shadowColor = 'rgba(0,0,0,0.1)';
        ctx.shadowBlur = 10;
        ctx.fill();
        
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#475569';
        ctx.font = '500 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, node.x, node.y + 35);
    });

    animationId = requestAnimationFrame(drawGraph);
}

function startGraphAnimation() {
    cancelAnimationFrame(animationId);
    setupGraphData();
    drawGraph();
}
