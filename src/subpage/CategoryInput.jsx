import { useId, useState } from "react";

export const defaultCategories = [
  "십일조", "주정헌금", "감사헌금", "선교헌금", "오병이어", "건축헌금", "일천번제",
];

export default function CategoryInput({ value, onChange, options = defaultCategories, inputRef, onConfirm }) {
  const id = useId();
  const listId = id + "-options";
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = options.filter(name => name.includes(value.trim()));
  const visible = open && matches.length > 0;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function choose(name) {
    onChange(name);
    close();
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (matches.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
      const next = event.key === "ArrowDown"
        ? (active + 1) % matches.length
        : (active <= 0 ? matches.length : active) - 1;
      setActive(next);
      document.getElementById(listId + "-" + next)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Tab" && visible && active >= 0) {
      choose(matches[active]);
    } else if (event.key === "Enter" && (open || onConfirm)) {
      event.preventDefault();
      if (visible && active >= 0) choose(matches[active]);
      else close();
      if ((visible && active >= 0) || value.trim()) onConfirm?.();
    }
  }

  return (
    <div className="category-input">
      <label htmlFor={id}>종류</label>
      <input id={id} ref={inputRef} enterKeyHint={onConfirm ? "next" : undefined} role="combobox" aria-autocomplete="list" aria-expanded={visible}
        aria-controls={listId} aria-activedescendant={visible && active >= 0 ? listId + "-" + active : undefined}
        required pattern=".*\S.*" maxLength={50} autoComplete="off" value={value}
        onFocus={() => setOpen(true)} onBlur={close} onKeyDown={handleKey}
        onChange={event => {
          onChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
      />
      <ul id={listId} role="listbox" aria-label="헌금 종류" hidden={!visible}>
        {matches.map((name, index) => (
          <li key={name} id={listId + "-" + index} role="option" aria-selected={active === index}
            onMouseDown={event => event.preventDefault()} onClick={() => { choose(name); onConfirm?.(); }}>
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}
