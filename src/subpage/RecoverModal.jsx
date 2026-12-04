import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import {
  getDeletedHistories,
  recoverHistory,
  destroyHistory,
} from "../api/history";

export default function RecoverModal({ setOpen, recoverAction }) {
  const [rows, setRows] = useState(null);
  async function load() {
    const res = await getDeletedHistories();
    if (!res) return alert("삭제 내역을 불러오지 못했습니다.");
    setRows(res.data);
  }
  useEffect(() => {
    load();
  }, []);
  async function change(action, id) {
    if (!(await action(id))) return alert("변경하지 못했습니다.");
    await load();
    recoverAction();
  }
  return (
    <Dialog wide title="삭제 내역 복구" onDismiss={() => setOpen(false)}>
      <div className="table-scroll">
        <table className="recovery-table">
          <thead>
            <tr>
              {["일자", "종류", "이름", "금액", "복구", "삭제"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows?.map((row) => (
              <tr key={row.id}>
                <td>{row.date}</td>
                <td>{row.category}</td>
                <td>{row.name}</td>
                <td>{row.amount.toLocaleString("ko-KR")}</td>
                <td>
                  <button onClick={() => change(recoverHistory, row.id)}>
                    복구
                  </button>
                </td>
                <td>
                  <button onClick={() => change(destroyHistory, row.id)}>
                    삭제
                  </button>
                </td>
              </tr>
            ))}
            {!rows?.length && (
              <tr>
                <td className="empty" colSpan={6}>
                  {rows ? "삭제된 내역이 없습니다" : "불러오는 중…"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer>
        <button className="primary" onClick={() => setOpen(false)}>
          확인
        </button>
      </footer>
    </Dialog>
  );
}
