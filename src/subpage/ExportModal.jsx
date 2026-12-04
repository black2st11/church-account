import React from "react";
import Dialog from "./Dialog";
import { getFile } from "../api/history";

const ExportModal = ({ setOpen, exports }) => {
  const clickFunc = async (url) => {
    let res = await getFile(url);
    if (!res || (res.status !== 202 && !res.data?.url)) {
      return alert("파일을 가져오는 데 실패하였습니다.");
    }
    if (res.status == 202) {
      return alert("해당하는 날짜에 데이터가 존재하지 않습니다.");
    }
    window.location = res.data.url;
  };

  return (
    <Dialog title="출력" onDismiss={() => setOpen(false)}>
      <div className="field-stack">
        {exports.map((item) => (
          <button key={item.link} onClick={() => clickFunc(item.link)}>
            {item.name}
          </button>
        ))}
      </div>
      <footer>
        <button className="primary" onClick={() => setOpen(false)}>
          나가기
        </button>
      </footer>
    </Dialog>
  );
};

export default ExportModal;
