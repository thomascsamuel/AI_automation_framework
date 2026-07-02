function checkConnection() {
  const statusBadge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  const fileContainer = document.getElementById('fileContainer');
  const fileName = document.getElementById('fileName');

  fetch('http://localhost:9876/info')
    .then(response => {
      if (!response.ok) throw new Error('Not connected');
      return response.json();
    })
    .then(data => {
      statusBadge.className = 'status-badge connected';
      statusText.textContent = 'Connected';
      fileContainer.style.display = 'block';
      fileName.textContent = data.targetFile;
    })
    .catch(() => {
      statusBadge.className = 'status-badge disconnected';
      statusText.textContent = 'Disconnected';
      fileContainer.style.display = 'none';
    });
}

// Check status on load
document.addEventListener('DOMContentLoaded', () => {
  checkConnection();
  // Poll every 3 seconds while popup is open
  setInterval(checkConnection, 3000);
});
