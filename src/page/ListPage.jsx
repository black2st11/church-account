import {
  FiCalendar,
  FiDownload,
  FiRotateCcw,
  FiRefreshCw,
} from "react-icons/fi";
import React, { useEffect, useState } from "react";
import { isMobile } from "react-device-detect";
import Dialog from "../subpage/Dialog";
import HistoryTable from "./HistoryTable";
import { MdOutlineDelete } from "react-icons/md";
import {
  deleteHistory,
  getHistories,
  saveHistory,
  isActive,
  destroyHistory,
} from "../api/history";
import { TbArrowBigLeftFilled, TbArrowBigRightFilled } from "react-icons/tb";
import {
  returnValueByNumber,
  returnValueByNumberFormat,
  focusItem,
  getToday,
} from "../util";
import UpdateModal from "../subpage/UpdateModal";
import ExportModal from "../subpage/ExportModal";
import RecoverModal from "../subpage/RecoverModal";

const defaultOptions = [
  { value: "십일조", label: "십일조" },
  { value: "주정헌금", label: "주정헌금" },
  { value: "감사헌금", label: "감사헌금" },
  { value: "선교헌금", label: "선교헌금" },
  { value: "생일감사", label: "생일감사" },
  { value: "오병이어", label: "오병이어" },
  { value: "건축헌금", label: "건축헌금" },
  { value: "일천번제", label: "일천번제" },
  { value: "성단봉사", label: "성단봉사" },
];

const sumData = (categoryArray) => {
  let data = new Intl.NumberFormat().format(
    categoryArray?.reduce((prevValue, value) => prevValue + value.amount, 0),
  );
  return data !== "NaN" ? data : 0;
};

const isExist = (arrayProps = [{}], inputProps = "") => {
  let flag = false;
  arrayProps.forEach((item) => {
    if (item.value == inputProps) {
      flag = true;
    }
  });
  return flag;
};

const Tables = ({
  data = [],
  options = [],
  updateAction,
  deleteAction,
  setPrevOrder,
  setNextOrder,
  setDeleteTable,
  refreshToggle,
}) => {
  return options.map((category, index) => (
    <section className="category-card" key={category.value}>
      <header className="category-heading">
        <h3>{category.value}</h3>
        <div className="icon-actions">
          <button
            aria-label={category.value + " 앞으로 이동"}
            disabled={!index}
            onClick={() => setPrevOrder(category.value)}
          >
            <TbArrowBigLeftFilled />
          </button>
          <button
            aria-label={category.value + " 뒤로 이동"}
            disabled={index === options.length - 1}
            onClick={() => setNextOrder(category.value)}
          >
            <TbArrowBigRightFilled />
          </button>
          <button
            aria-label={category.value + " 항목 삭제"}
            onClick={() => setDeleteTable(category.value)}
          >
            <MdOutlineDelete />
          </button>
        </div>
        <div className="category-total"><strong>{sumData(data[category.value])}원</strong><span>{data[category.value]?.length || 0}건</span></div>
      </header>
      <HistoryTable
        rows={data[category.value] || []}
        edit={updateAction}
        discard={deleteAction}
        destroy={async (id) => {
          if (!(await destroyHistory(id))) return alert("삭제하지 못했습니다.");
          refreshToggle();
        }}
      />
    </section>
  ));
};

const ListPage = () => {
  const [enabled, setEnabled] = useState(null);
  const [date, setDate] = useState(getToday());
  const [draftDate, setDraftDate] = useState(null);
  const [exportModal, setExportModal] = useState(false);
  const [updateModal, setUpdateModal] = useState(false);
  const [recoverModal, setRecoverModal] = useState(false);
  const [item, setItem] = useState({ name: "", category: null, amount: 0 });
  const [updateId, setUpdateId] = useState(null);
  const [options, setOptions] = useState(defaultOptions);
  const [result, setResult] = useState(null);
  const data = result?.data || {};
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const [search, setSearch] = useState("");
  const [refreshToggle, setRefreshToggle] = useState(false);
  const entries = Object.values(data).flat();
  useEffect(() => {
    if (isMobile) {
      window.location.replace("/camera");
    } else {
      isActive().then(setEnabled);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    getHistories(date).then((res) => {
      if (!current) return;
      if (!res) {
        setResult((previous) => previous || { error: true });
        setNotice("내역을 불러오지 못했습니다. 다시 조회해 주세요.");
        return;
      }
      setResult({ data: res.data });
      setOptions((previous) => [
        ...previous,
        ...Object.keys(res.data)
          .filter((key) => !isExist(previous, key))
          .map((key) => ({ value: key, label: key })),
      ]);
    });
    return () => { current = false; };
  }, [date, refreshToggle, enabled]);

  const submit = async () => {
    let res = await saveHistory({ ...item, date });
    if (!res) {
      return alert("항목 저장중 에러발생");
    }
    setItem({ ...item, name: "", amount: 0 });
    setRefreshToggle((value) => !value);
    focusItem("name");
    return true;
  };

  const updateAction = async (id) => {
    setUpdateId(id);
    setUpdateModal(true);
  };

  const deleteAction = async (id) => {
    let res = await deleteHistory({ id });
    if (!res) {
      return setNotice("삭제 처리가 정상적으로 이루어지지 않았습니다.");
    }
    setRefreshToggle((value) => !value);
    setNotice("삭제가 완료되었습니다.");
  };

  const findKey = (key, array = []) => {
    let index = -1;
    array.forEach((v, i) => {
      if (v.value == key) {
        index = i;
      }
    });
    return index;
  };

  const setPrevOrder = (key) => {
    let index = findKey(key, options);

    if (index === 0) {
      return;
    }

    let switch_key = options[index - 1];
    let left = options.slice(0, index - 1);
    let right = options.slice(index + 1, options.length);
    left.push({ value: key, label: key });
    left.push(switch_key);
    let newOptions = left.concat(right);
    setOptions(newOptions);
  };

  const setNextOrder = (key) => {
    let index = findKey(key, options);
    if (index == options.length - 1) {
      return;
    }
    let switch_key = options[index + 1];

    let left = options.slice(0, index);
    let right = options.slice(index + 2, options.length);
    left.push(switch_key);
    left.push({ value: key, label: key });
    let newOptions = left.concat(right);
    setOptions(newOptions);
  };

  const setDeleteTable = (key) => {
    if (data[key]) {
      setNotice(
        "해당 테이블에는 데이터가 존재합니다. 데이터 삭제이후에 시도해주세요.",
      );
    } else {
      let newOptions = [];
      options.forEach((value) => {
        if (value.value != key) {
          newOptions.push(value);
        }
      });
      setOptions(newOptions);
    }
  };

  if (enabled === null) return null;
  if (!enabled) return <p>회계 입력을 사용할 수 없습니다.</p>;

  return (
    <main className="ledger">
      {notice && (
        <p className="toast" role="status">
          {notice}
        </p>
      )}
      <div className="ledger-toolbar">
        <h1 className="sr-only">헌금 장부</h1>
        <div className="toolbar-actions">
          <button onClick={() => setDraftDate(date)}>
            <FiCalendar /> {date} · 날짜 조회
          </button>
          <button onClick={() => setExportModal(true)}>
            <FiDownload /> 출력
          </button>
          <button onClick={() => setRecoverModal(true)}>
            <FiRotateCcw /> 복구하기
          </button>
          <button onClick={() => setRefreshToggle((value) => !value)}>
            <FiRefreshCw /> 새로고침
          </button>
        </div>
      </div>
      <div className="ledger-main">
        {result?.data ? <>
          <section className="ledger-summary" aria-label="조회일 집계">
            <div>
              <span>헌금 합계</span>
              <strong>
                {entries
                  .reduce((sum, row) => sum + row.amount, 0)
                  .toLocaleString("ko-KR")}
                <small>원</small>
              </strong>
            </div>
            <div>
              <span>등록 내역</span>
              <strong>
                {entries.length}
                <small>건</small>
              </strong>
            </div>
          </section>
          <section className="ledger-details">
            <div className="categories-toolbar">
              <h2>항목별 내역</h2>
              <form
                className="add-category"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = search.trim();
                  if (!name) return;
                  if (isExist(options, name))
                    return setNotice("이미 등록된 항목입니다.");
                  setOptions([...options, { value: name, label: name }]);
                  setSearch("");
                }}
              >
                <input
                  aria-label="추가할 헌금 항목"
                  placeholder="추가할 헌금 항목"
                  value={search}
                  maxLength={50}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button>추가</button>
              </form>
            </div>

            <div
              className="category-list"
              role="region"
              aria-label="항목별 표 가로 보기"
              tabIndex={0}
            >
              <Tables
                data={data}
                options={options}
                updateAction={updateAction}
                deleteAction={deleteAction}
                setPrevOrder={setPrevOrder}
                setNextOrder={setNextOrder}
                setDeleteTable={setDeleteTable}
                refreshToggle={() => setRefreshToggle((value) => !value)}
              />
            </div>
          </section>
        </> : <p role="status">{result?.error ? "조회에 실패했습니다." : "내역을 불러오는 중입니다."}</p>}
      </div>
      <form
        className="ledger-entry"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2>헌금 입력</h2>
        <label htmlFor="category">
          종류
          <select
            id="category"
            required
            value={item.category || ""}
            onChange={(e) => setItem({ ...item, category: e.target.value })}
          >
            <option value="" disabled>
              종류 선택
            </option>
            {options.map((o) => (
              <option key={o.value}>{o.value}</option>
            ))}
          </select>
        </label>
        <label htmlFor="name">
          이름
          <input
            id="name"
            required
            maxLength={50}
            value={item.name}
            onChange={(e) => setItem({ ...item, name: e.target.value })}
          />
        </label>
        <label htmlFor="amount">
          금액 (원)
          <input
            id="amount"
            inputMode="numeric"
            value={returnValueByNumberFormat(item.amount)}
            onChange={(e) =>
              setItem({ ...item, amount: returnValueByNumber(e.target.value) })
            }
          />
        </label>
        <button className="primary">저장</button>
      </form>
      {draftDate !== null && (
        <Dialog title="날짜 설정" onDismiss={() => setDraftDate(null)}>
          <label className="field-stack">
            조회일
            <input
              type="date"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
            />
          </label>
          <footer>
            <button className="primary" disabled={!draftDate} onClick={() => {
              if (draftDate !== date) {
                setResult(null);
                setDate(draftDate);
              }
              setDraftDate(null);
            }}>
              확인
            </button>
          </footer>
        </Dialog>
      )}
      {exportModal && (
        <ExportModal
          setOpen={setExportModal}
          exports={[
            { name: "엑셀출력", link: `export_excel_by_week?date=${date}` },
            {
              name: "디모데 출력",
              link: `export_excel_for_dimode?date=${date}`,
            },
            { name: "xml출력", link: `export_xml?date=${date}` },
          ]}
        />
      )}
      {updateModal && (
        <UpdateModal
          updateAction={() => {
            setRefreshToggle((value) => !value);
          }}
          setOpen={(e) => {
            setUpdateModal(e);
          }}
          id={updateId}
          options={options}
        />
      )}
      {recoverModal && (
        <RecoverModal
          recoverAction={() => {
            setRefreshToggle((value) => !value);
          }}
          setOpen={(e) => {
            setRecoverModal(e);
          }}
        />
      )}
    </main>
  );
};

export default ListPage;
