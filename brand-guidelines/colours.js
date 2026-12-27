(() => {
  const proof = document.querySelector('.colour-proof');
  if (!proof) return;
  const status = proof.querySelector('[role="status"]');
  let reset, request = 0;
  proof.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const code = button.querySelector('code');
    const current = ++request;
    clearTimeout(reset);
    proof.querySelector('.copied')?.classList.remove('copied');
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(code.textContent);
      if (current !== request) return;
      code.classList.add('copied');
      status.textContent = `Copied ${code.textContent}.`;
    } catch {
      if (current !== request) return;
      // If the browser blocks clipboard access, leave the value selected.
      window.getSelection()?.selectAllChildren(code);
      status.textContent = 'Hex code selected. Copy it manually.';
    }
    reset = setTimeout(() => {
      code.classList.remove('copied');
      status.textContent = '';
    }, 1600);
  });
})();
