// Before / after slider: the range input only sets --pos; the CSS does the rest. Keyboard: arrow keys move it 5% (the input's step).
for (const r of document.querySelectorAll('.ba input[type=range]')) r.addEventListener('input', () => r.closest('.ba').style.setProperty('--pos', `${r.value}%`));
