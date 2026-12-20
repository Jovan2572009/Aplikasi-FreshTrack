document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.login-card form');
  const submitBtn = form.querySelector('button[type="submit"]');

  // Kotak error disisipkan secara dinamis hanya saat login gagal
  const errorBox = document.createElement('div');
  errorBox.className = 'ft-error-inline';
  errorBox.style.display = 'none';
  form.parentNode.insertBefore(errorBox, form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.style.display = 'none';
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memeriksa...';

    try {
      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Login gagal.');
      }

      window.location.href = '/dashboard.html';
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.style.display = 'block';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });
});
