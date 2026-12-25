import { SmilePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";

/** What people reach for in a chat; the phone's or computer's own keyboard has the rest. */
const GROUPS: readonly { name: string; emoji: readonly string[] }[] = [
  {
    name: "Faces",
    emoji:
      "😀 😄 😁 😅 😂 🤣 😊 🙂 😉 😍 😘 😋 😜 🤪 😎 🤩 🥳 🤔 🤨 😐 😴 🥱 😮 😳 🥺 😢 😭 😤 😡 🤯 😱 🥶 🤗 🫡 🤫 🙄".split(
        " ",
      ),
  },
  {
    name: "Hands and hearts",
    emoji: "👍 👎 👌 ✌️ 🤞 🤙 👋 👏 🙌 🙏 💪 🤝 👀 ❤️ 🧡 💛 💚 💙 💜 💔 💯 🔥 ✨ 🎉".split(" "),
  },
  {
    name: "Work and food",
    emoji: "✅ ❌ ⚠️ 📌 📎 📅 ⏰ 📦 🚚 🏗️ 🔧 🔩 💻 📞 💡 🚀 ☕ 🍵 🍜 🍚 🍗 🍕 🍰 🎂".split(" "),
  },
];

/** The writing bar's emoji: a small set in a popover, put in the text one by one. */
export function EmojiButton({ disabled, onPick }: { disabled: boolean; onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-9 text-secondary pointer-coarse:h-11 pointer-coarse:w-9"
          aria-label="Insert an emoji"
          disabled={disabled}
        >
          <SmilePlus aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="max-h-72 w-72 p-2"
        // The text box takes the focus back when an emoji is picked.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {GROUPS.map(({ name, emoji }) => (
          <section key={name} aria-label={name}>
            <h4 className="px-1 pt-1.5 pb-1 text-12 font-medium text-tertiary">{name}</h4>
            <div className="grid grid-cols-8 pointer-coarse:grid-cols-6">
              {emoji.map((one) => (
                <Button
                  key={one}
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 text-18 pointer-coarse:size-11"
                  aria-label={one}
                  onClick={() => {
                    setOpen(false);
                    onPick(one);
                  }}
                >
                  {one}
                </Button>
              ))}
            </div>
          </section>
        ))}
      </PopoverContent>
    </Popover>
  );
}
