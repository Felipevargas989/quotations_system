import { Smile } from "lucide-react";
import MenuDeAcciones from "../../components/MenuDeAcciones";

/** Los de siempre en WhatsApp, y los de la casa. */
const GRUPOS: { nombre: string; emojis: string[] }[] = [
  {
    nombre: "Caritas",
    emojis:
      "😀 😃 😄 😁 😅 😂 🤣 😊 🙂 😉 😍 🥰 😘 😋 😎 🤗 🤩 🥳 🤔 😮 😢 😭 😔 😬 🙈 😴".split(
        " ",
      ),
  },
  {
    nombre: "Manos y corazones",
    emojis: "👍 👎 👌 🙌 👏 🙏 🤝 💪 👋 🤞 👉 👇 ❤️ 🧡 💛 💚 💙 💜 💕 💖".split(
      " ",
    ),
  },
  {
    nombre: "El complejo",
    emojis:
      "🏡 🛖 🌳 🌲 🌿 🌻 🌸 ☀️ 🌙 ⭐ 🌧️ 🏊 🛁 🔥 🐶 🍽️ 🥗 🥩 🍰 ☕ 🍷 🥂".split(
        " ",
      ),
  },
  {
    nombre: "Celebración y avisos",
    emojis:
      "🎉 🎂 🎁 🎈 💍 💃 🎶 📸 📅 ⏰ 📍 🚗 🚌 📞 📧 📎 💳 ✅ ❌ ⚠️ ✨ 💯".split(
        " ",
      ),
  },
];

/** El botón de la carita: queda abierto para poner varios. */
export default function Emoticones({
  desactivado,
  onElegir,
}: {
  readonly desactivado: boolean;
  readonly onElegir: (emoji: string) => void;
}) {
  return (
    <MenuDeAcciones
      etiqueta="Emoticones"
      desactivado={desactivado}
      tono="ambar"
      abre="arriba"
      boton={<Smile className="w-5 h-5" />}
      acciones={[]}
      pie={() => (
        <div className="w-72 max-h-64 overflow-y-auto px-2 pb-1">
          {GRUPOS.map((g) => (
            <div key={g.nombre} role="group" aria-label={g.nombre}>
              <p className="px-1 pt-2 pb-1 text-xs text-gray-500">{g.nombre}</p>
              <div className="grid grid-cols-8">
                {g.emojis.map((e) => (
                  <button
                    key={e}
                    type="button"
                    aria-label={e}
                    // La caja no pierde el cursor.
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => onElegir(e)}
                    className="h-8 text-xl leading-none rounded hover:bg-gray-100"
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    />
  );
}
