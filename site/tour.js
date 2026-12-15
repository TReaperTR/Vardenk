'use strict';

// A self-contained product tour. Never read an installed Vardenk profile.
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const nav = $('#nav');
const toggle = $('#toggle');
function menu(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.querySelector('use').setAttribute('href', open ? '#close' : '#menu');
}
toggle.addEventListener('click', () => {
  const open = !nav.classList.contains('open');
  menu(open);
  if (open) nav.querySelector('a').focus({preventScroll: true});
});
document.addEventListener('click', e => {
  if (!toggle.contains(e.target) && nav.classList.contains('open')) menu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.bar') && nav.classList.contains('open')) menu(false);
});

const screens = $$('.views button');
const buttons = $$('.modes button');
const description = document.createElement('p');
description.className = 'tour-description';
description.setAttribute('aria-live', 'polite');
$('.views').after(description);
let current = 0;
function highlight(group, selected) {
  for (const button of group) button.setAttribute('aria-pressed', String(button === selected));
}
function updateImage(link, file, alt) {
  const path = './media/' + file + '.png';
  link.setAttribute('href', path);
  const img = link.querySelector('img');
  img.alt = alt;
  if (img.getAttribute('src') !== path) img.src = path;
}
function showScreen(position) {
  current = (position + screens.length) % screens.length;
  const item = screens[current];
  const title = item.querySelector('span').firstChild.textContent;
  const text = item.querySelector('small').textContent;
  highlight(screens, item);
  updateImage($('.computer .zoom'), item.dataset.shot, title + '. ' + text);
  description.textContent = text;
  $('#screen-caption').textContent = String(current + 1).padStart(2, '0') + ' / ' +
    String(screens.length).padStart(2, '0') + ' · ' + title;
}
screens.forEach((button, index) => button.addEventListener('click', () => showScreen(index)));
$$('[data-step]').forEach(button => button.addEventListener('click', () => showScreen(current + Number(button.dataset.step))));
showScreen(0);

// Figures match the screenshots from the app's built-in sample profiles.
const profiles = {
  ev: [$('.mode-copy h3').textContent, $('.mode-copy p').textContent, $('.phone img').alt],
  kasa: ['Kasada kaç lira var?', 'Güne 12.000 ₺ ile başladın. Nakit satışı kasaya ekle, kartla ödenen satışı ayrı kaydet. Veresiye bırakan müşterinin ödemesini defterden takip et.', 'Esnaf. Dükkân kasası, nakit satış, kartlı satış ve veresiye defteri.'],
  ozet: ['Bu ay ne kadar harcadım?', '77.500 ₺ gelirden 47.610 ₺ çıktı. Bekleyen faturaları da ayırınca 26.470,14 ₺ kalıyor. Sıradaki ödemelerin tarihlerini hemen altta görebilirsin.', 'Bireysel. Gelir, gider, bekleyen faturalar ve yaklaşan ödemeler.'],
  burs: ['Ders ekipmanı için ne kadar birikti?', '8.500 ₺ bursun var. 5.500 ₺ tutarındaki hedefin için ilk 255 ₺’yi ayırdın. Kalan tutarı takip et, arkadaşlarınla paylaştığın bir hesaptan yalnızca kendi payını yaz.', 'Üniversiteli. Günlük pay ve 5.500 ₺ tutarındaki ekipman hedefi.'],
  kolay: ['Maaş gününe kaç gün kaldı?', 'Büyük yazıyla açılan bu örnekte sıradaki maaşa iki gün var. Özet bölümünde gelirini, harcadığın tutarı ve henüz ödemediğin faturaları tek paragrafta oku.', 'Emekli. Büyük yazıyla maaş günü ve kalan tutarın sade özeti.'],
  harclik: ['Kulaklığıma ne kadar kaldı?', '2.000 ₺ harçlığından kantin ve ulaşım için 270 ₺ harcadın. Kalan 1.730 ₺ içinden bir tutar seçip kulaklık kumbarana ekleyebilirsin.', 'Harçlık. Harcamalar ve 2.500 ₺ tutarındaki kulaklık kumbarası.']
};
function profile(name) {
  const [title, text, alt] = profiles[name];
  highlight(buttons, buttons.find(b => b.dataset.profile === name));
  $('.mode-copy h3').textContent = title;
  $('.mode-copy p').textContent = text;
  updateImage($('.phone'), name, alt);
}
buttons.forEach(b => b.addEventListener('click', () => profile(b.dataset.profile)));
$$('[data-mode]').forEach(a => a.addEventListener('click', () => profile(a.dataset.mode)));

const demo = $('#demo');
const lightbox = $('#lightbox');
const format = new Intl.NumberFormat('tr-TR');
const scenarios = {
  home: { initial: 29400, change: -450, label: 'Market alışverişi', result: 'Ev bütçesinden 450 ₺ düştü. Dükkân kasası aynı kaldı.' },
  shop: { initial: 12000, change: 850, label: 'Nakit satış', result: 'Dükkân kasasına 850 ₺ eklendi. Ev bütçesi aynı kaldı.' }
};
function applyExample(button, active) {
  const key = button.dataset.event;
  const item = scenarios[key];
  const value = item.initial + (active ? item.change : 0);
  $('#' + key + '-total').textContent = format.format(value) + ' ₺';
  button.setAttribute('aria-pressed', String(active));
  button.firstChild.textContent = active ? 'Geri al' : item.label;
  button.setAttribute('aria-label', (active ? 'Geri al · ' : '') + item.label + ' ' + button.querySelector('strong').textContent);
}
function reset() {
  $$('[data-event]').forEach(button => applyExample(button, false));
  $('#receipt').textContent = 'Ev ve dükkân için iki ayrı başlangıç tutarı var.';
}
$$('[data-demo]').forEach(el => el.addEventListener('click', event => {
  event.preventDefault();
  reset();
  demo.showModal();
}));
$$('[data-event]').forEach(b => b.addEventListener('click', () => {
  const active = b.getAttribute('aria-pressed') !== 'true';
  applyExample(b, active);
  const item = scenarios[b.dataset.event];
  $('#receipt').textContent = active ? item.result : item.label + ' geri alındı.';
}));
$('#reset').addEventListener('click', reset);
demo.addEventListener('close', reset);

function setZoom(large) {
  $('.full').classList.toggle('big', large);
  $('.full').scrollTo(0, 0);
  $('#magnify').setAttribute('aria-pressed', String(large));
  $('#magnify').textContent = large ? 'Ekrana sığdır' : 'Yakınlaştır';
}
$$('a.zoom').forEach(link => link.addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const mobile = link.classList.contains('phone');
  const img = link.querySelector('img');
  $('#picture-title').textContent = mobile ? $('.modes [aria-pressed=true]').textContent : $('#screen-caption').textContent;
  $('.full').classList.toggle('mobile', mobile);
  $('.full img').src = img.src;
  $('.full img').alt = img.alt;
  $('#source').href = link.href;
  setZoom(false);
  lightbox.showModal();
}));
$('#magnify').addEventListener('click', () => setZoom(!$('.full').classList.contains('big')));
$$('[data-close]').forEach(btn => btn.addEventListener('click', () => btn.closest('dialog').close()));
for (const dialog of [lightbox, demo]) {
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
}
document.documentElement.classList.add('ready');
