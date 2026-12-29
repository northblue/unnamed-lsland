import { mountPreview } from '../../src/app/water-preview/scene.js';
import { messages } from '../../src/game/messages.js';
import { DEFAULT_WATER_DETAIL } from '../../src/game/waterDetail.js';
import { createTrial } from './models.js';

const $ = selector => document.querySelector(selector);
const models = ['watery', 'any', 'swash'];
let lang = 'zh', model = 'watery', paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let trial, scene, run, results = {}, live = null;
const buttons = {};
const height = $('#height'), detail = $('#detail');
detail.value = DEFAULT_WATER_DETAIL;
function render() {
  const text = messages[lang].waterPreview;
  document.documentElement.lang = lang;
  document.title = text.title + ' · Unnamed Island';
  $('strong').textContent = text.title;
  $('small').textContent = text.trial;
  $('#language').textContent = lang === 'zh' ? messages.zh.auth.enLabel : messages.en.auth.zhLabel;
  $('canvas').setAttribute('aria-label', text.scene);
  $('nav').setAttribute('aria-label', text.mode);
  for (const name of models) {
    const button = buttons[name];
    const active = model === name;
    button.disabled = !!run || !trial.gains[name];
    button.setAttribute('aria-pressed', String(active));
    button.firstChild.textContent = text[name];
    const stat = button.lastChild;
    stat.textContent = !trial.gains[name] ? text.unsupported :
      results[name] ? results[name].join(' / ') + ' · ' + [...results[name]].sort((a,b) => a-b)[1] + ' FPS' :
      active && live !== null ? text.live + ' ' + live + ' FPS' : '— FPS';
  }
  $('#pause').disabled = $('#reset').disabled = !!run;
  $('canvas').style.pointerEvents = run ? 'none' : '';
  for (const [input, label] of [[height, text.strength], [detail, text.detail]]) {
    input.disabled = !!run;
    input.setAttribute('aria-label', label);
    input.setAttribute('aria-valuetext', input.value + '%');
    input.parentElement.querySelector('span').textContent = label;
    input.parentElement.querySelector('output').value = input.value + '%';
  }
  $('#pause').textContent = paused ? text.play : text.pause;
  $('#reset').textContent = text.reset;
  $('#test').textContent = run ? text.stop : text.bench;
  $('p').textContent = run ? text.running + ' ' + text[model] + ' ' + run.values.length + '/4' :
    Object.keys(results).length ? text.result : paused ? text.paused : text.trialHint;
}
function configure(time) {
  live = null;
  scene.configure(model, Number(height.value) / 100, paused, time);
  render();
}
function endTest(cancel) {
  if (cancel) results = {};
  ({ model, paused } = run);
  run = null;
  configure(4);
}
function onFps(name, fps) {
  if (name !== model) return;
  live = fps;
  if (!run) { render(); return; }
  run.values.push(fps);
  if (run.values.length < 4) { render(); return; }
  // Omit the first second (shaders / warm-up) in every mode.
  results[name] = run.values.slice(1);
  run.values = [];
  // Leave the current animation frame before resetting the loop and clock.
  queueMicrotask(() => {
    if (!run) return;
    if (!run.queue.length) return endTest(false);
    model = run.queue.shift();
    configure(4);
  });
}
try {
  scene = mountPreview($('canvas'), onFps, renderer => (trial = createTrial(renderer)));
  for (const name of models) {
    const button = document.createElement('button');
    button.append(document.createElement('b'), document.createElement('span'));
    button.onclick = () => { model = name; configure(); };
    $('nav').append(button);
    buttons[name] = button;
  }
  $('#language').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; render(); };
  height.oninput = () => { results = {}; configure(); };
  detail.oninput = () => {
    results = {};
    scene.setSurfaceDetail(Number(detail.value));
    render();
  };
  $('#pause').onclick = () => { paused = !paused; configure(); };
  $('#reset').onclick = () => scene.reset();
  $('#test').onclick = () => {
    if (run) return endTest(true);
    scene.reset();
    results = {};
    run = { model, paused, values: [], queue: models.filter(name => trial.gains[name]) };
    model = run.queue.shift();
    paused = false;
    height.value = '100';
    configure(4);
  };
  window.addEventListener('resize', () => { if (run) endTest(true); });
  $('footer').hidden = false;
  configure(4);
} catch (error) {
  $('footer').remove();
  $('p').textContent = messages[lang].waterPreview.error;
  console.error(error);
}
