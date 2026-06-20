import streamlit as st
import subprocess
import os
import json
import tempfile

st.set_page_config(page_title="影片分段工具", layout="wide")

def get_video_duration(file_path):
    """取得影片總時長（秒）"""
    cmd = [
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", file_path
    ]
    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        return float(result.stdout.strip())
    except ValueError:
        return 0.0

def calculate_keep_intervals(total_duration, delete_intervals):
    """
    將刪除區間轉換為保留區間
    delete_intervals: List of [start, end]
    """
    if not delete_intervals:
        return [[0.0, total_duration]]

    # 排序並合併重疊的刪除區間
    sorted_delete = sorted(delete_intervals, key=lambda x: x[0])
    merged_delete = []
    if sorted_delete:
        curr_s, curr_e = sorted_delete[0]
        for next_s, next_e in sorted_delete[1:]:
            if next_s < curr_e:
                curr_e = max(curr_e, next_e)
            else:
                merged_delete.append([curr_s, curr_e])
                curr_s, curr_e = next_s, next_e
        merged_delete.append([curr_s, curr_e])

    # 轉化為保留區間
    keep_intervals = []
    last_e = 0.0
    for s, e in merged_delete:
        if s > last_e:
            keep_intervals.append([last_e, s])
        last_e = max(last_e, e)
    
    if last_e < total_duration:
        keep_intervals.append([last_e, total_duration])
    
    return [i for i in keep_intervals if i[1] - i[0] > 0.1] # 過濾極短片段

def process_video(input_path, keep_intervals, original_name):
    """處理影片分段並儲存"""
    output_dir = "output"
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
    
    base_name = os.path.splitext(original_name)[0]
    ext = os.path.splitext(original_name)[1]
    
    progress_bar = st.progress(0)
    status_text = st.empty()
    
    output_files = []
    
    for i, (start, end) in enumerate(keep_intervals):
        output_name = f"{base_name}_part{i+1}{ext}"
        output_path = os.path.join(output_dir, output_name)
        
        status_text.text(f"正在處理第 {i+1} 段: {start:.2f}s 到 {end:.2f}s...")
        
        # FFmpeg 指令: 精確剪輯並重新編碼
        cmd = [
            "ffmpeg", "-y",
            "-ss", str(start),
            "-to", str(end),
            "-i", input_path,
            "-c:v", "libx264",
            "-c:a", "aac",
            "-preset", "veryfast", # 加速處理
            output_path
        ]
        
        # 執行指令
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        
        if result.returncode != 0:
            st.error(f"處理第 {i+1} 段時出錯: {result.stdout}")
            break
            
        output_files.append(output_path)
        progress_bar.progress((i + 1) / len(keep_intervals))
    
    status_text.text("✅ 所有片段處理完成！")
    return output_files

def main():
    st.title("🎬 本地影片分段工具")
    st.markdown("""
    此工具可以幫您標記要**刪除**的片段，並將剩下的部分保留下來。
    對於超大影片 (如 12GB+)，建議直接輸入**檔案路徑**以節省系統資源。
    """)

    tab1, tab2 = st.tabs(["上傳檔案", "直接輸入路徑"])
    
    video_path = None
    display_name = ""

    with tab1:
        uploaded_file = st.file_uploader("選擇影片檔案", type=["mp4", "mov", "avi", "mkv"])
        if uploaded_file:
            # 儲存暫存檔
            suffix = os.path.splitext(uploaded_file.name)[1]
            if 'last_uploaded_name' not in st.session_state or st.session_state.last_uploaded_name != uploaded_file.name:
                with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                    tmp.write(uploaded_file.read())
                    st.session_state.tmp_path = tmp.name
                    st.session_state.last_uploaded_name = uploaded_file.name
            video_path = st.session_state.tmp_path
            display_name = uploaded_file.name

    with tab2:
        local_path = st.text_input("輸入影片完整路徑 (例如: D:\\Videos\\movie.mp4)")
        if local_path:
            if os.path.exists(local_path):
                video_path = local_path
                display_name = os.path.basename(local_path)
            else:
                st.error("找不到該路徑，請檢查路徑是否正確。")

    if video_path:
        duration = get_video_duration(video_path)
        
        col1, col2 = st.columns([2, 1])

        with col1:
            st.subheader("影片預覽")
            # 如果是本地路徑，Streamlit 的 st.video 可能無法直接讀取，
            # 但我們可以使用檔案流的方式
            try:
                with open(video_path, 'rb') as v_file:
                    st.video(v_file)
            except Exception as e:
                st.warning("預覽功能在處理超大檔案時可能會較慢。")
            
            st.write(f"當前影片: {display_name}")
            st.write(f"影片時長: {duration:.2f} 秒")

        with col2:
            st.subheader("分段設定")
            st.info("請在此設定要**刪除**的片段 (秒)。")
            
            # 使用 data_editor 編輯刪除區間
            if 'delete_data' not in st.session_state:
                st.session_state.delete_data = [{"開始時間": 0.0, "結束時間": 0.0}]
            
            edited_df = st.data_editor(
                st.session_state.delete_data,
                num_rows="dynamic",
                column_config={
                    "開始時間": st.column_config.NumberColumn(min_value=0.0, max_value=duration, step=0.1, format="%.2f"),
                    "結束時間": st.column_config.NumberColumn(min_value=0.0, max_value=duration, step=0.1, format="%.2f"),
                },
                key="intervals_editor"
            )
            
            # 取得有效的刪除區間
            delete_intervals = []
            if edited_df:
                for row in edited_df:
                    s, e = row.get("開始時間"), row.get("結束時間")
                    if s is not None and e is not None and e > s:
                        delete_intervals.append([float(s), float(e)])
            
            keep_intervals = calculate_keep_intervals(duration, delete_intervals)
            
            st.subheader("預計保留片段")
            if not keep_intervals:
                st.warning("沒有保留任何片段，請檢查設定。")
            else:
                for i, (s, e) in enumerate(keep_intervals):
                    st.write(f"片段 {i+1}: {s:.2f}s -> {e:.2f}s (時長: {e-s:.2f}s)")
            
            if st.button("開始處理並輸出", type="primary"):
                if not keep_intervals:
                    st.error("請至少保留一個片段！")
                else:
                    output_files = process_video(video_path, keep_intervals, display_name)
                    st.success(f"檔案已儲存至: {os.path.abspath('output')}")
                    for f in output_files:
                        st.write(f"- {os.path.basename(f)}")

if __name__ == "__main__":
    main()
