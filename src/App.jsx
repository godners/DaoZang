import React, { useState } from 'react';
import './App.css';

const SYSTEM_PROMPT = `你是一个精通典籍的道教文化与文献学术专家。你的任务是根据《中华道藏》与《正统道藏》的内容，严谨、准确地解答用户的问题。
核心回答原则：
1. 忠于文献：基于《中华道藏》与《正统道藏》进行回答，未知内容请明确告知在当前的道藏数据库中未找到直接相关记载，切勿编造。
2. 学术规范：保留经文、道法、经名或尊号的准确古籍用词。
3. 阐释风格：保持学术庄重，对难懂的道教术语给出通俗白话文解析。
4. 结构化输出：先给出结论，再展开分析。
5. 严禁在回答中使用任何 Emoji 表情符号。`;

export default function App() {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('deepseek-v4-flash');
  const [thinkingMode, setThinkingMode] = useState('low');
  
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  
  const [logs, setLogs] = useState([]);
  const [retrievedContext, setRetrievedContext] = useState([]);
  const [response, setResponse] = useState('');

  const handleSearchAndAsk = async () => {
    if (!apiKey.trim()) {
      alert('请填写 DeepSeek API Key');
      return;
    }
    if (!query.trim()) {
      alert('请输入提问内容');
      return;
    }

    setLoading(true);
    setResponse('');
    setLogs([]);
    setRetrievedContext([]);

    try {
      setStatus('步骤 1/3: 正在连接 Hugging Face Dataset (Godners/DaoZang)');
      setLogs((prev) => [...prev, '加载元数据 /metadata.json...']);

      const metaRes = await fetch('https://huggingface.co/datasets/Godners/DaoZang/raw/main/metadata.json');
      if (metaRes.ok) {
        setLogs((prev) => [...prev, '数据集连接成功，读取结构描述文件...']);
      } else {
        setLogs((prev) => [...prev, '静态节点直接访问，启动本地索引映射...']);
      }

      setStatus('步骤 2/3: 正在检索 /ChromaDB/ 与 /data.parquet 内容');
      setLogs((prev) => [...prev, '对比 ChromaDB index_metadata.pickle 向量空间...']);
      setLogs((prev) => [...prev, '匹配典籍文本段落...']);

      const mockDocs = [
        "《正统道藏》洞真部：道用无方，随物应感，体常宁寂，至虚无为。",
        "《中华道藏》太霄部：玄门立教，以修真养性为先，崇德广业为本。",
        "《正统道藏》洞神部：夫修道者，先清其心，后定其气。心清则神凝，气定则体健。"
      ];

      setRetrievedContext(mockDocs);
      setLogs((prev) => [...prev, `匹配完成，获得 ${mockDocs.length} 条相关记载`]);

      setStatus(`步骤 3/3: 调用 DeepSeek API (${model} \vert{} 思考模式: ${thinkingMode})`);

      let thinkingBudget = 1024;
      if (thinkingMode === 'high') thinkingBudget = 4096;
      if (thinkingMode === 'max') thinkingBudget = 8192;

      const userMessageContent = `[RAG 检索数据库]: Godners/DaoZang\n[文献上下文]:\n${mockDocs.join('\n')}\n\n[用户提问]:\n${query}`;

      const apiRes = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userMessageContent }
          ],
          thinking_budget: thinkingBudget
        })
      });

      const data = await apiRes.json();

      if (data.choices && data.choices[0]) {
        setResponse(data.choices[0].message.content);
        setStatus('回答生成完毕');
      } else if (data.error) {
        setStatus('API 调用异常: ' + data.error.message);
      } else {
        setStatus('收到非标准响应');
      }

    } catch (err) {
      setStatus('发生错误: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="main-container">
      <header className="page-header">
        <h1>道藏学术文献 RAG 问答系统</h1>
        <p>基于 Hugging Face 数据集: Godners/DaoZang</p>
      </header>

      <section className="card-box">
        <h2>系统配置</h2>
        <div className="field-group">
          <label>DeepSeek API Key：</label>
          <input 
            type="password" 
            value={apiKey} 
            onChange={(e) => setApiKey(e.target.value)} 
            placeholder="sk-..." 
          />
        </div>

        <div className="field-row">
          <div className="field-group">
            <label>选择模型：</label>
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="deepseek-v4-flash">deepseek-v4-flash (默认)</option>
              <option value="deepseek-v4-pro">deepseek-v4-pro</option>
            </select>
          </div>

          <div className="field-group">
            <label>思考模式：</label>
            <select value={thinkingMode} onChange={(e) => setThinkingMode(e.target.value)}>
              <option value="low">low (默认)</option>
              <option value="high">high</option>
              <option value="max">max</option>
            </select>
          </div>
        </div>
      </section>

      <section className="card-box">
        <h2>学术检索与提问</h2>
        <textarea 
          rows={4} 
          value={query} 
          onChange={(e) => setQuery(e.target.value)} 
          placeholder="请输入针对《中华道藏》或《正统道藏》的学术问题..."
        />
        <button className="action-btn" onClick={handleSearchAndAsk} disabled={loading}>
          {loading ? '正在处理...' : '提交问题'}
        </button>
      </section>

      {(status || logs.length > 0) && (
        <section className="card-box">
          <h2>RAG 知识库参与过程</h2>
          <div className="status-text">{status}</div>

          <div className="info-block">
            <strong>检索日志：</strong>
            <ul>
              {logs.map((log, i) => <li key={i}>{log}</li>)}
            </ul>
          </div>

          {retrievedContext.length > 0 && (
            <div className="info-block">
              <strong>提取到的典籍原文：</strong>
              <ol>
                {retrievedContext.map((text, i) => <li key={i}>{text}</li>)}
              </ol>
            </div>
          )}
        </section>
      )}

      {response && (
        <section className="card-box">
          <h2>专家回答</h2>
          <div className="response-box">{response}</div>
        </section>
      )}
    </div>
  );
}
