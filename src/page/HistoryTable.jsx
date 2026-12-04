import { useState } from "react";
import { FiEdit2, FiFilter, FiTrash, FiTrash2 } from "react-icons/fi";
import Dialog from "../subpage/Dialog";

export default function HistoryTable({ rows, edit, discard, destroy }) {
  const [sort, setSort] = useState({ key: "", direction: 1 });
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [names, setNames] = useState([]);
  const filtered = rows.filter(
    (row) => !names.length || names.some((name) => row.name.includes(name)),
  );
  if (sort.key)
    filtered.sort(
      (a, b) =>
        sort.direction *
        (sort.key === "amount"
          ? a.amount - b.amount
          : a.name.localeCompare(b.name, "ko", { sensitivity: "base" })),
    );
  function sortHeading(key, label) {
    const selected = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={
          selected
            ? sort.direction === 1
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <button
          onClick={() =>
            setSort(
              selected && sort.direction === -1
                ? { key: "", direction: 1 }
                : { key, direction: selected ? -1 : 1 },
            )
          }
        >
          {label}{" "}
          <span aria-hidden="true">
            {selected ? (sort.direction === 1 ? "↑" : "↓") : "↕"}
          </span>
        </button>
        {key === "name" && (
          <button
            aria-label="이름 필터"
            aria-pressed={Boolean(names.length)}
            onClick={() => {
              setSearch("");
              setFilterOpen(true);
            }}
          >
            <FiFilter />
          </button>
        )}
      </th>
    );
  }
  return (
    <>
      <div className="table-scroll">
        <table className="history-table">
          <thead>
            <tr>
              {sortHeading("name", "이름")}
              {sortHeading("amount", "금액")}
              <th scope="col">더보기</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.amount.toLocaleString("ko-KR")}</td>
                <td>
                  <div className="icon-actions">
                    <button
                      title="수정"
                      aria-label="수정"
                      onClick={() => edit(row.id)}
                    >
                      <FiEdit2 />
                    </button>
                    <button
                      title="삭제"
                      aria-label="삭제"
                      onClick={() => discard(row.id)}
                    >
                      <FiTrash />
                    </button>
                    <button
                      title="완전삭제"
                      aria-label="완전삭제"
                      onClick={() => destroy(row.id)}
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={3} className="empty">
                  {names.length
                    ? "조건에 맞는 내역이 없습니다"
                    : "등록된 내역이 없습니다"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filterOpen && (
        <Dialog title="이름 필터" onDismiss={() => setFilterOpen(false)}>
          <input
            type="search"
            aria-label="이름 검색"
            placeholder="이름 검색"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="filter-list">
            {[...new Set(rows.map((row) => row.name))]
              .filter((name) => name.includes(search))
              .map((name) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={names.includes(name)}
                    onChange={(e) =>
                      setNames(
                        e.target.checked
                          ? [...names, name]
                          : names.filter((n) => n !== name),
                      )
                    }
                  />{" "}
                  {name}
                </label>
              ))}
          </div>
          <footer>
            <button onClick={() => setNames([])}>초기화</button>
            <button className="primary" onClick={() => setFilterOpen(false)}>
              확인
            </button>
          </footer>
        </Dialog>
      )}
    </>
  );
}
