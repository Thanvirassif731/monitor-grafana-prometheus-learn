async function callEndpoint(card, path) {
  const button = card.querySelector('.request-button');
  const result = card.querySelector('.result');
  const meta = card.querySelector('.result-meta');
  const output = card.querySelector('code');
  const started = performance.now();

  button.disabled = true;
  result.hidden = false;
  meta.classList.remove('error');
  meta.textContent = 'Requesting…';
  output.textContent = '';

  try {
    const response = await fetch(path, { headers: { accept: 'application/json' } });
    const body = await response.json();
    const elapsed = Math.round(performance.now() - started);
    meta.textContent = `${response.status} ${response.statusText} · ${elapsed} ms`;
    if (!response.ok) {
      meta.classList.add('error');
    }
    output.textContent = JSON.stringify(body, null, 2);
  } catch (error) {
    meta.classList.add('error');
    meta.textContent = 'Request failed';
    output.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

for (const card of document.querySelectorAll('.endpoint-card[data-endpoint]:not([data-endpoint="/dummy-users"])')) {
  card.querySelector('.request-button').addEventListener('click', () => {
    callEndpoint(card, card.dataset.endpoint);
  });
}

const usersCard = document.querySelector('[data-endpoint="/dummy-users"]');
const usersForm = usersCard.querySelector('.users-form');

usersForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const count = usersForm.elements.count.value;
  const path = `/dummy-users?count=${encodeURIComponent(count)}`;
  usersCard.querySelector('.endpoint-path').textContent = path;
  callEndpoint(usersCard, path);
});
