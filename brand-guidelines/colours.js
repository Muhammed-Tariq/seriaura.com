(() => {
  const proof = document.querySelector('.colour-proof');
  if (!proof) return;
  const status = proof.querySelector('[role="status"]');
  const hint = status.textContent;
  let reset;
  proof.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const code = button.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = `Copied ${code.textContent}.`;
    } catch {
      // If the browser blocks clipboard access, leave the value selected.
      window.getSelection()?.selectAllChildren(code);
      status.textContent = 'Hex code selected. Copy it manually.';
    }
    clearTimeout(reset);
    reset = setTimeout(() => { status.textContent = hint; }, 2400);
  });
})();
