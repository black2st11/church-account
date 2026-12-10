import { useEffect, useRef, useState } from "react";
import { FiEdit3, FiPlus, FiChevronRight } from "react-icons/fi";
import decodeQR from "jsqr";
import { isCameraActive, saveCameraEntry } from "../api/history";
import { getToday } from "../util";

import CategoryInput, { defaultCategories } from "../subpage/CategoryInput";

const maxAmount = 2147483647;

function scannedEntry(text) {
  const [name, category] = text.split(",");
  return name && category ? { name, category, amount: 0 } : null;
}

export default function CameraPage() {
  const [enabled, setEnabled] = useState(null);
  const [cameraError, setCameraError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [activeDevice, setActiveDevice] = useState("");
  const [devices, setDevices] = useState([]);
  const [device, setDevice] = useState("");
  const [categories, setCategories] = useState(defaultCategories);
  const [entry, setEntry] = useState(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const categoryInput = useRef(null);
  const amountInput = useRef(null);
  const video = useRef(null);
  const savingRef = useRef(false);
  useEffect(() => {
    isCameraActive().then(setEnabled);
  }, []);
  const editing = Boolean(entry);
  useEffect(() => {
    if (!enabled || editing) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(window.isSecureContext
        ? "이 브라우저는 카메라를 지원하지 않습니다."
        : "휴대폰 카메라를 켜려면 이 화면을 HTTPS 주소로 열어주세요.");
      return;
    }
    const preview = video.current;
    let stopped = false;
    let stream;
    let timer;
    function stopCamera() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      if (preview.srcObject === stream) preview.srcObject = null;
    }
    async function start() {
      setCameraError("");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: device ? { deviceId: { exact: device } } : { facingMode: { ideal: "environment" } },
        });
        if (stopped) return stopCamera();
        preview.srcObject = stream;
        await preview.play();
        if (stopped) return;
        setActiveDevice(stream.getVideoTracks()[0]?.getSettings().deviceId || "");
        navigator.mediaDevices.enumerateDevices().then(inputs => {
          if (!stopped) setDevices(inputs.filter(input => input.kind === "videoinput"));
        }).catch(() => {});
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        function scan() {
          if (stopped) return;
          if (preview.readyState >= 2 && preview.videoWidth && preview.videoHeight) {
            const scale = Math.min(1, 960 / Math.max(preview.videoWidth, preview.videoHeight));
            const width = Math.max(1, Math.round(preview.videoWidth * scale));
            const height = Math.max(1, Math.round(preview.videoHeight * scale));
            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width;
              canvas.height = height;
            }
            ctx.drawImage(preview, 0, 0, width, height);
            const result = decodeQR(ctx.getImageData(0, 0, width, height).data, width, height);
            const scanned = result && scannedEntry(result.data);
            if (scanned) {
              stopCamera();
              setNotice("");
              setEntry(scanned);
              return;
            }
          }
          timer = setTimeout(scan, 160);
        }
        scan();
      } catch (error) {
        if (stopped) return;
        stopCamera();
        setCameraError(error.name === "NotAllowedError"
          ? "브라우저 설정에서 카메라 권한을 허용한 뒤 다시 켜주세요."
          : "카메라를 열 수 없습니다. 연결 상태를 확인한 뒤 다시 켜주세요.");
      }
    }
    start();
    return stopCamera;
  }, [enabled, editing, device, attempt]);
  async function submit(event) {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveCameraEntry({ ...entry, date: getToday() });
      if (result) {
        const category = entry.category.trim();
        setCategories(previous => previous.includes(category) ? previous : [...previous, category]);
        setEntry(null);
      }
      setNotice(
        result
          ? "저장했습니다."
          : "저장하지 못했습니다. 입력값과 활성 상태를 확인해주세요.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  if (!enabled)
    return (
      <p>{enabled === null ? "확인 중…" : "회계 입력을 사용할 수 없습니다."}</p>
    );
  return (
    <main className="camera-input">
      <header className="capture-title">
        <time dateTime={getToday()}>{new Intl.DateTimeFormat("ko-KR", {month:"long", day:"numeric", weekday:"long"}).format(new Date(getToday() + "T12:00:00"))}</time>
        <h1>{entry ? "헌금 내역 입력" : "모바일 헌금 입력"}</h1>
      </header>
      <div className="capture-options" hidden={Boolean(entry)}>
        <video
          hidden={Boolean(cameraError)}
          aria-label="QR 실시간 카메라"
          ref={video}
          autoPlay
          muted
          playsInline
          width="300"
          height="300"
        />
        {devices.length > 1 && (
          <label>
            카메라{" "}
            <select
              value={device || activeDevice}
              onChange={(e) => setDevice(e.target.value)}
            >
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `카메라 ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <p role="status">{cameraError || "카메라에 QR 코드를 비춰주세요."}</p>
        {cameraError && window.isSecureContext && navigator.mediaDevices?.getUserMedia && (
          <button onClick={() => setAttempt(n => n + 1)}>카메라 다시 켜기</button>
        )}
        <button onClick={() => setEntry({ name: "", category: "", amount: 0 })}>
          <FiEdit3 aria-hidden="true" /> 수동 입력 <FiChevronRight aria-hidden="true" />
        </button>
      </div>
      {entry && (
        <form className="capture-form" onSubmit={submit}>
          <fieldset disabled={saving}>
            <div className="identity-fields">
              <label>
                이름
                <input required autoFocus={entry.name === ""} enterKeyHint="next" maxLength={50} value={entry.name}
                  onKeyDown={event => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                    event.preventDefault();
                    if (entry.name.trim()) categoryInput.current.focus();
                  }}
                  onChange={event => setEntry({ ...entry, name: event.target.value })} />
              </label>
              <CategoryInput
                value={entry.category}
                options={categories}
                inputRef={categoryInput}
                onConfirm={() => amountInput.current.focus()}
                onChange={category => setEntry({ ...entry, category })}
              />
            </div>
            <label className="amount-field">
              금액 (원)
              <input
                type="text"
                ref={amountInput}
                inputMode="numeric"
                required
                value={entry.amount.toLocaleString("ko-KR")}
                onChange={(e) => {
                  const input = e.currentTarget;
                  const digits = input.value.replaceAll(",", "");
                  if (!/^\d*$/.test(digits) || Number(digits) > maxAmount) return;
                  const amount = digits === "" ? "" : Number(digits);
                  const digitsBeforeCaret = input.value.slice(0, input.selectionStart).replaceAll(",", "").length;
                  const formatted = amount.toLocaleString("ko-KR");
                  let caret = 0;
                  let count = 0;
                  while (caret < formatted.length && count < digitsBeforeCaret) {
                    if (formatted[caret++] !== ",") count++;
                  }
                  setEntry({ ...entry, amount });
                  requestAnimationFrame(() => input.setSelectionRange(caret, caret));
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setEntry({ ...entry, amount: 0 })}
            >
              금액 초기화
            </button>
            <div className="denominations">
              {[500, 1000, 5000, 10000, 50000, 100000].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={n + "원 추가"}
                  disabled={Number(entry.amount) + n > maxAmount}

                  onClick={() =>
                    setEntry({ ...entry, amount: Number(entry.amount) + n })
                  }
                ><FiPlus aria-hidden="true" />{n.toLocaleString("ko-KR")}원</button>
              ))}
            </div>
            <div className="form-actions"><button type="button" onClick={() => setEntry(null)}>
              취소
            </button>
            <button className="primary" type="submit">{saving ? "저장 중…" : "저장"}</button></div>
          </fieldset>
        </form>
      )}
      <p role="status">{notice}</p>
    </main>
  );
}
