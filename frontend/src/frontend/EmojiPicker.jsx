import { useState } from 'react';

const groups = [
  ['Caras y personas', '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 👋 🤚 ✋ 🖖 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 👍 👎 ✊ 👊 👏 🙌 👐 🤲 🤝 🙏 💪'],
  ['Animales y naturaleza', '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦅 🦉 🦋 🐝 🐢 🐬 🐳 🌵 🌲 🌳 🌴 🌱 🌿 🍀 🌹 🌷 🌸 🌻 🌼 🌎 🌙 ⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ ☁️ 🌧️ ❄️'],
  ['Comida y bebida', '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥕 🌽 🥔 🍞 🥐 🧀 🥚 🍳 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🥗 🍝 🍜 🍣 🍤 🍚 🍦 🍩 🍪 🎂 🍰 🍫 🍿 ☕ 🍵 🧃 🥤 🧋'],
  ['Actividades y viajes', '⚽ 🏀 🏈 ⚾ 🎾 🏐 🎱 🏓 🏸 🥊 🏆 🥇 🎯 🎮 🎲 🎨 🎭 🎤 🎧 🎼 🎹 🎸 🚗 🚕 🚌 🚎 🏎️ 🚑 🚒 🚲 🛵 🏍️ ✈️ 🚀 🚁 ⛵ 🚢 🚆 🏠 🏡 🏢 🏖️ 🏝️ 🏔️ ⛰️ 🌋 🏕️ 🌅 🌄'],
  ['Objetos y símbolos', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✅ ❌ ❓ ❗ 💬 👀 🎉 🎊 🎁 🎈 🧸 💌 💐 💍 💎 📱 💻 📷 📸 📚 📖 📝 ✏️ 💡 🔑 🔒 🔔 🎵 🎶 ♻️'],
];
const aliases = { '😂':'risa reir lagrimas', '🤣':'risa reir', '😊':'sonrisa feliz', '😍':'amor enamorado', '🥰':'amor cariño', '😘':'beso', '😢':'triste llorar', '😭':'llorar triste', '❤️':'amor corazon', '👍':'bien pulgar', '👏':'aplauso', '🔥':'fuego', '🎉':'fiesta', '☕':'cafe' };
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

export default function EmojiPicker({ onPick }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(0);
  const visible = query.trim() ? groups.flatMap(([name, list]) => list.split(' ').filter(emoji => normalize(`${name} ${aliases[emoji] || ''} ${emoji}`).includes(normalize(query))).map(emoji => emoji)) : groups[category][1].split(' ');
  return <div className="emoji-picker">
    <input aria-label="Buscar emojis" placeholder="Buscar emojis: amor, risa, comida…" value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" />
    <div className="emoji-categories" aria-label="Categorías de emojis">{groups.map(([name], i) => <button type="button" key={name} aria-label={name} aria-pressed={category === i && !query} onClick={() => {setCategory(i); setQuery('');}}>{['😀','🐾','🍔','⚽','❤️'][i]}</button>)}</div>
    <p className="muted">{query ? 'Resultados' : groups[category][0]}</p>
    <div className="emoji-grid">{visible.map(emoji => <button key={emoji} type="button" aria-label={aliases[emoji] || emoji} onClick={() => onPick(emoji)}>{emoji}</button>)}</div>
    {!visible.length && <p>No se encontraron emojis.</p>}
  </div>;
}
