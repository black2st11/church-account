import { useEffect, useState } from "react";
import CategoryInput from "./CategoryInput";
import Dialog from "./Dialog";
import { getHistory, updateHistory } from "../api/history";
import { returnValueByNumberFormat, parseAmountInput } from "../util";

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
          <CategoryInput
            value={data.category}
            options={options.map(option => option.value)}
            onChange={category => setData({ ...data, category })}
          />
          <label>
            금액
            <input
              inputMode="numeric"
              value={returnValueByNumberFormat(data.amount)}
              onChange={(e) =>
                setData({
                  ...data,
                  amount: parseAmountInput(e.target.value, data.amount),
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
