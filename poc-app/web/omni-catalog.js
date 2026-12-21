const field = (id) => document.getElementById(id);
const status = field('status');
const buttons = [field('sync'), field('check')];

async function requestSync(method) {
  const token = field('token').value.trim();
  if (!token) return field('token').reportValidity();
  for (const button of buttons) button.disabled = true;
  status.removeAttribute('data-error');
  status.textContent = method === 'POST' ? 'Đang tải danh mục từ Omni…' : 'Đang đọc trạng thái…';
  try {
    const options = { method, headers: { authorization: `Bearer ${token}` }, cache: 'no-store' };
    if (method === 'POST') {
      options.headers['content-type'] = 'application/json';
      options.body = JSON.stringify({
        email: field('email').value, password: field('password').value,
        agencyOnly: field('agency').checked, audience: field('audience').value,
      });
      field('password').value = '';
    }
    const response = await fetch('/catalog/sync', options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    if (data.syncing) status.textContent = 'Đang có lượt đồng bộ.';
    else if (!data.syncedAt) status.textContent = 'Chưa có lượt đồng bộ Omni.';
    else {
      const time = new Date(data.syncedAt).toLocaleString('vi-VN');
      status.textContent = `${data.count} dịch vụ · ${data.agencyOnly ? 'Phạm vi đại lý' : 'Toàn bộ dịch vụ tài khoản có quyền đọc'} · ${time}`;
    }
  } catch (error) {
    status.dataset.error = '';
    status.textContent = error.message;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}

field('sync-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void requestSync('POST');
});
field('check').addEventListener('click', () => void requestSync('GET'));
