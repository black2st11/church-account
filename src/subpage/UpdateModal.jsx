import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import { getHistory, updateHistory } from "../api/history";
import { returnValueByNumberFormat, returnValueByNumber } from "../util";

export default function UpdateModal({ setOpen, id, options, updateAction }) {
  const [data, setData] = useState(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    getHistory(id).then((res) => {
      if (res) setData({ ...res.data, id });
      else alert("내역을 불러오지 못했습니다.");
    });
  }, [id]);
  async function save(e) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    if (!(await updateHistory(data))) {
      setPending(false);
      return alert("수정하지 못했습니다. 입력값을 확인해주세요.");
    }
    updateAction();
    setOpen(false);
  }
  return (
    <Dialog title="헌금 내역 수정" onDismiss={() => setOpen(false)}>
      {data && (
        <form onSubmit={save} className="field-stack">
          <label>
            이름
            <input
              autoFocus
              required
              maxLength={50}
              value={data.name}
              onChange={(e) => setData({ ...data, name: e.target.value })}
            />
          </label>
          <label>
            종류
            <select
              value={data.category}
              onChange={(e) => setData({ ...data, category: e.target.value })}
            >
              {options.map((o) => (
                <option key={o.value}>{o.value}</option>
              ))}
            </select>
          </label>
          <label>
            금액
            <input
              inputMode="numeric"
              value={returnValueByNumberFormat(data.amount)}
              onChange={(e) =>
                setData({
                  ...data,
                  amount: returnValueByNumber(e.target.value),
                })
              }
            />
          </label>
          <footer>
            <button type="button" onClick={() => setOpen(false)}>
              취소
            </button>
            <button className="primary" disabled={pending}>
              수정
            </button>
          </footer>
        </form>
      )}
    </Dialog>
  );
}
