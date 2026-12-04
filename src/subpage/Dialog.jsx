import { useEffect, useId, useRef } from "react";
import { FiX } from "react-icons/fi";

export default function Dialog({ title, onDismiss, wide, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={wide ? "sheet wide" : "sheet"}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onDismiss();
      }}
    >
      <div className="sheet-body">
        <header>
          <h2 id={titleId}>{title}</h2>
          <button className="quiet" aria-label="닫기" onClick={onDismiss}>
            <FiX />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
