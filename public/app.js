const examples = {
  python: {
    file: 'main.py',
    items: [
      ['Hello, Python', 'Change the name and write a second print statement.', '# Make it your own!\nname = "Coder"\nprint(f"Hello, {name}!")\n'],
      ['Loops and totals', 'Add up the numbers from 1 through 10. Then try summing only the even numbers.', 'total = 0\nfor number in range(1, 11):\n    # Add number to total here\n    pass\nprint(total)\n'],
      ['Read input', 'Open Program input and enter your name before you run the code.', 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n'],
    ],
  },
  java: {
    file: 'Main.java',
    items: [
      ['Hello, Java', 'Change the greeting and add another line of output. Keep the main class named Main.', 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Java!");\n    }\n}\n'],
      ['Count with a loop', 'Change the loop to print only the even numbers from 2 to 10.', 'public class Main {\n    public static void main(String[] args) {\n        for (int number = 1; number <= 10; number++) {\n            System.out.println(number);\n        }\n    }\n}\n'],
      ['Read input', 'Enter a line under Program input to give the scanner something to read.', 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        System.out.println("Hello, " + scanner.nextLine() + "!");\n    }\n}\n'],
    ],
  },
  html: {
    file: 'index.html',
    items: [
      ['Build a profile', 'Make the page your own with a heading, a short bio, and a list.', '<main>\n  <h1>Hey, I’m Alex</h1>\n  <p>I’m learning to build websites.</p>\n  <h2>Things I like</h2>\n  <ul>\n    <li>Coding</li>\n    <li>Music</li>\n  </ul>\n</main>\n'],
      ['Make a recipe page', 'Add ingredients in an unordered list and steps in an ordered list.', '<main>\n  <h1>My favorite recipe</h1>\n  <h2>Ingredients</h2>\n  <ul><li>Add an ingredient</li></ul>\n  <h2>Steps</h2>\n  <ol><li>Add a step</li></ol>\n</main>\n'],
    ],
  },
  css: {
    file: 'styles.css',
    items: [
      ['Style a card', 'Change the card color, spacing, and rounded corners. Your styles apply to the current HTML draft.', 'body {\n  background: #e9f8f0;\n  font-family: system-ui;\n  padding: 24px;\n}\n\nmain {\n  background: white;\n  border-radius: 16px;\n  padding: 20px;\n  max-width: 420px;\n  margin: auto;\n}\n\nh1 {\n  color: #15654f;\n}\n'],
      ['Style a list', 'Use the li selector to add spacing or experiment with different list markers.', 'body {\n  font-family: system-ui;\n  padding: 20px;\n}\n\nli {\n  margin-bottom: 8px;\n  color: #15654f;\n}\n'],
    ],
  },
};

const get = (id) => document.getElementById(id);
const code = get('code');
const output = get('output');
const preview = get('preview');
const exercise = get('exercise');
const stdin = get('stdin');
const runButton = get('run');
const buttons = document.querySelectorAll('[data-lang]');
let saved = {};
try {
  const stored = JSON.parse(localStorage.getItem('codeyard.v1') || '{}');
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) saved = stored;
} catch {}
let language = Object.hasOwn(examples, saved.language) ? saved.language : 'python';
let busy = false;
let outputVersion = 0;
const web = () => language === 'html' || language === 'css';
const draft = (lang) => saved[lang]?.code ?? examples[lang].items[0][2];
const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const tokens = /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*|<\/?[a-zA-Z][^<>]*>|\b(?:public|class|static|void|int|new|import|for|if|else|while|return|in|range|print|pass|def|input|True|False|String)\b|\b\d+(?:\.\d+)?\b/g;

function paint() {
  let html = '';
  let end = 0;
  for (const match of code.value.matchAll(tokens)) {
    const token = match[0];
    html += escape(code.value.slice(end, match.index));
    const color = /^(?:\/\/|\/\*|<!--)/.test(token) || (language === 'python' && token.startsWith('#')) ? 'com'
      : /^['"]/.test(token) ? 'str' : /^\d/.test(token) ? 'num' : token.startsWith('<') ? 'tag' : 'kw';
    html += '<span class="' + color + '">' + escape(token) + '</span>';
    end = match.index + token.length;
  }
  get('highlight').innerHTML = html + escape(code.value.slice(end)) + '\n';
  get('lines').textContent = code.value.split('\n').map((_, index) => index + 1).join('\n');
  const before = code.value.slice(0, code.selectionStart).split('\n');
  get('position').textContent = 'Ln ' + before.length + ', Col ' + (before.at(-1).length + 1);
  syncScroll();
}

function syncScroll() {
  get('highlight').scrollTop = code.scrollTop;
  get('highlight').scrollLeft = code.scrollLeft;
  get('lines').style.transform = 'translateY(-' + code.scrollTop + 'px)';
}

function save() {
  saved.language = language;
  saved[language] = { code: code.value, exercise: exercise.selectedIndex, stdin: stdin.value };
  try { localStorage.setItem('codeyard.v1', JSON.stringify(saved)); } catch {}
}

function clearOutput() {
  outputVersion++;
  preview.hidden = true;
  preview.removeAttribute('srcdoc');
  output.hidden = false;
  output.textContent = web() ? 'Run the preview to see your page here.' : 'Run your code to see the result here.';
}

function showExercise() {
  const [title, description] = examples[language].items[exercise.selectedIndex];
  get('challenge-title').textContent = title;
  get('challenge-text').textContent = description;
}

function updateRunLabel() {
  runButton.disabled = busy && !web();
  get('run-label').textContent = web() ? 'Run preview' : busy ? 'Running…' : 'Run code';
}

function openLanguage(next) {
  language = next;
  const config = examples[next];
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.lang === next));
  get('filename').textContent = config.file;
  get('output-title').textContent = web() ? 'Preview' : 'Output';
  get('stdin-panel').hidden = web();
  exercise.replaceChildren(...config.items.map(([title], index) => new Option(title, index)));
  exercise.selectedIndex = config.items[saved[next]?.exercise] ? saved[next].exercise : 0;
  code.value = draft(next);
  code.setSelectionRange(0, 0);
  code.scrollTop = code.scrollLeft = 0;
  stdin.value = saved[next]?.stdin ?? '';
  showExercise();
  clearOutput();
  updateRunLabel();
  paint();
  save();
}

async function run() {
  if (web()) {
    const html = draft('html');
    const css = draft('css');
    preview.srcdoc = '<!doctype html><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'; base-uri \'none\'">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>' + html;
    output.hidden = true;
    preview.hidden = false;
    return;
  }
  if (busy) return;
  busy = true;
  const version = ++outputVersion;
  updateRunLabel();
  output.textContent = 'Running…';
  try {
    const response = await fetch('/run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, code: code.value, stdin: stdin.value }),
    });
    const result = await response.json();
    if (version !== outputVersion) return;
    output.textContent = result.error ?? (result.output
      ? result.output + (result.exitCode ? '\nExited with code ' + result.exitCode + '.' : '')
      : result.exitCode ? 'Exited with code ' + result.exitCode + '.' : 'Finished with no output.');
  } catch {
    if (version === outputVersion) output.textContent = 'Could not reach the code runner. Try again.';
  } finally {
    busy = false;
    updateRunLabel();
  }
}

for (const button of buttons) button.onclick = () => {
  if (button.dataset.lang !== language) openLanguage(button.dataset.lang);
};
code.addEventListener('input', () => { save(); paint(); });
code.addEventListener('scroll', syncScroll);
for (const event of ['click', 'keyup', 'select']) code.addEventListener(event, paint);
code.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
    save();
    paint();
  }
});
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    run();
  }
});
stdin.oninput = save;
exercise.onchange = () => { showExercise(); save(); };
get('restore').onclick = () => {
  const starter = examples[language].items[exercise.selectedIndex][2];
  if (code.value === starter) return;
  if (code.value.trim() && !examples[language].items.some((item) => item[2] === code.value)
      && !window.confirm('Replace your current draft with this exercise’s starter code?')) return;
  code.value = starter;
  code.setSelectionRange(0, 0);
  code.scrollTop = code.scrollLeft = 0;
  save();
  paint();
  clearOutput();
  code.focus();
};
get('clear').onclick = clearOutput;
runButton.onclick = run;
openLanguage(language);
