import { Prisma, type PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { readInteractionDetail } from "../core/interactionLog.js";

const adminListQuerySchema = z.object({
  employee_id: z.string().trim().optional(),
  team_id: z.string().trim().optional(),
  status: z.string().trim().optional(),
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().positive().max(200).default(50)
});

const includeContentSchema = z.object({
  include_content: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => value === true || (typeof value === "string" && ["true", "1", "yes"].includes(value.toLowerCase())))
});

export function registerAdminInteractionRoutes(app: FastifyInstance, config: AppConfig, prisma: PrismaClient): void {
  app.get("/admin", async (_request, reply) => reply.status(308).header("location", "/admin/interactions").send());

  app.get("/admin/interactions", async (_request, reply) => {
    reply.header("content-type", "text/html; charset=utf-8");
    reply.header("cache-control", "no-store");
    return adminInteractionsHtml();
  });

  app.get("/admin/api/interactions", async (request, reply) => {
    const query = adminListQuerySchema.parse(request.query);
    const where = buildWhere(query);
    const rows = await prisma.llmInteraction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: query.limit
    });

    reply.header("cache-control", "no-store");
    return {
      rows: rows.map(toInteractionRow),
      summary: buildSummary(rows),
      query: {
        employee_id: query.employee_id ?? "",
        team_id: query.team_id ?? "",
        status: query.status ?? "",
        q: query.q ?? "",
        limit: query.limit
      }
    };
  });

  app.get("/admin/api/interactions/:requestId", async (request, reply) => {
    const params = z.object({ requestId: z.string().min(1) }).parse(request.params);
    const query = includeContentSchema.parse(request.query);
    const detail = await readInteractionDetail(prisma, request, params.requestId, query.include_content, config);
    if (!detail) return reply.status(404).send({ error: "interaction_not_found" });
    reply.header("cache-control", "no-store");
    return detail;
  });
}

function buildWhere(query: z.infer<typeof adminListQuerySchema>): Prisma.LlmInteractionWhereInput {
  const q = query.q?.trim();
  return {
    employeeId: query.employee_id || undefined,
    teamId: query.team_id || undefined,
    status: query.status || undefined,
    OR: q
      ? [
          { requestId: { contains: q, mode: "insensitive" } },
          { employeeId: { contains: q, mode: "insensitive" } },
          { teamId: { contains: q, mode: "insensitive" } },
          { clientApp: { contains: q, mode: "insensitive" } },
          { requestedModel: { contains: q, mode: "insensitive" } },
          { routedModel: { contains: q, mode: "insensitive" } },
          { executionModel: { contains: q, mode: "insensitive" } },
          { requestRedactedPreview: { contains: q, mode: "insensitive" } },
          { responseRedactedPreview: { contains: q, mode: "insensitive" } }
        ]
      : undefined
  };
}

type InteractionListRow = Awaited<ReturnType<PrismaClient["llmInteraction"]["findMany"]>>[number];

function toInteractionRow(row: InteractionListRow) {
  return {
    request_id: row.requestId,
    employee_id: row.employeeId,
    team_id: row.teamId,
    client_app: row.clientApp,
    requested_model: row.requestedModel,
    routed_model: row.routedModel,
    execution_model: row.executionModel,
    routing_profile: row.routingProfile,
    route_variant: row.routeVariant,
    route_tags: row.routeTags,
    decision: row.decision,
    status: row.status,
    intent: row.intent,
    difficulty: row.difficulty,
    sensitivity: row.sensitivity,
    risk: row.risk,
    reason_codes: row.reasonCodes,
    prompt_length: row.promptLength,
    request_preview: row.requestRedactedPreview,
    response_preview: row.responseRedactedPreview,
    input_tokens: row.inputTokens,
    output_tokens: row.outputTokens,
    total_tokens: row.totalTokens,
    latency_ms: row.latencyMs,
    created_at: row.createdAt,
    updated_at: row.updatedAt
  };
}

function buildSummary(rows: InteractionListRow[]) {
  const byEmployee = new Map<
    string,
    {
      employee_id: string;
      team_id: string;
      total_requests: number;
      success_requests: number;
      failure_requests: number;
      total_tokens: number;
      latest_at: Date | null;
    }
  >();

  for (const row of rows) {
    const current =
      byEmployee.get(row.employeeId) ??
      {
        employee_id: row.employeeId,
        team_id: row.teamId,
        total_requests: 0,
        success_requests: 0,
        failure_requests: 0,
        total_tokens: 0,
        latest_at: null
      };
    current.total_requests += 1;
    if (row.status === "success") current.success_requests += 1;
    if (row.status === "failure") current.failure_requests += 1;
    current.total_tokens += row.totalTokens ?? 0;
    if (!current.latest_at || row.createdAt > current.latest_at) current.latest_at = row.createdAt;
    byEmployee.set(row.employeeId, current);
  }

  const employees = Array.from(byEmployee.values()).sort((a, b) => b.total_requests - a.total_requests);
  return {
    total_requests: rows.length,
    success_requests: rows.filter((row) => row.status === "success").length,
    failure_requests: rows.filter((row) => row.status === "failure").length,
    total_tokens: rows.reduce((sum, row) => sum + (row.totalTokens ?? 0), 0),
    employees
  };
}

function adminInteractionsHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>LLM Gateway 交互索引</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f7f8fb;
        --surface: #ffffff;
        --surface-muted: #f0f3f7;
        --line: #d8dee8;
        --text: #172033;
        --muted: #647084;
        --accent: #2457d6;
        --accent-soft: #e8eefc;
        --danger: #b42318;
        --success: #087443;
        --warning: #a15c00;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        background: var(--bg);
        color: var(--text);
      }

      main {
        width: min(1440px, calc(100vw - 32px));
        margin: 0 auto;
        padding: 24px 0 40px;
      }

      header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 24px;
        margin-bottom: 18px;
      }

      h1 {
        margin: 0 0 8px;
        font-size: 30px;
        letter-spacing: 0;
      }

      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.65;
      }

      button,
      input,
      select {
        font: inherit;
      }

      button {
        border: 1px solid var(--accent);
        background: var(--accent);
        color: #fff;
        border-radius: 6px;
        padding: 10px 14px;
        cursor: pointer;
      }

      button.secondary {
        color: var(--text);
        border-color: var(--line);
        background: var(--surface);
      }

      .status-line {
        min-height: 22px;
        color: var(--muted);
        font-size: 13px;
      }

      .toolbar {
        display: grid;
        grid-template-columns: repeat(5, minmax(140px, 1fr)) auto auto;
        gap: 10px;
        align-items: end;
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 14px;
        margin-bottom: 16px;
      }

      label {
        display: grid;
        gap: 6px;
        color: var(--muted);
        font-size: 12px;
      }

      input,
      select {
        width: 100%;
        border: 1px solid var(--line);
        background: #fff;
        color: var(--text);
        border-radius: 6px;
        padding: 9px 10px;
        min-height: 40px;
      }

      .metrics {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 16px;
      }

      .metric,
      .panel {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 8px;
      }

      .metric {
        padding: 14px;
      }

      .metric strong {
        display: block;
        margin-top: 6px;
        font-size: 24px;
      }

      .metric span {
        color: var(--muted);
        font-size: 13px;
      }

      .layout {
        display: grid;
        grid-template-columns: 320px minmax(0, 1fr);
        gap: 16px;
        align-items: start;
      }

      .panel {
        overflow: hidden;
      }

      .panel h2 {
        margin: 0;
        padding: 14px 16px;
        font-size: 16px;
        border-bottom: 1px solid var(--line);
      }

      .employee-list {
        display: grid;
      }

      .employee-row {
        display: grid;
        gap: 5px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--line);
        cursor: pointer;
      }

      .employee-row:last-child {
        border-bottom: 0;
      }

      .employee-row:hover {
        background: var(--surface-muted);
      }

      .employee-row strong,
      .meta-line {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .meta-line {
        color: var(--muted);
        font-size: 12px;
      }

      .table-wrap {
        width: 100%;
        overflow-x: auto;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        min-width: 1180px;
      }

      th,
      td {
        border-bottom: 1px solid var(--line);
        padding: 10px 12px;
        text-align: left;
        vertical-align: top;
        font-size: 13px;
      }

      th {
        position: sticky;
        top: 0;
        background: #f8fafc;
        color: var(--muted);
        font-weight: 600;
        z-index: 1;
      }

      code {
        border-radius: 4px;
        background: var(--surface-muted);
        padding: 2px 5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }

      .preview {
        max-width: 360px;
        white-space: pre-wrap;
        color: #29344a;
        line-height: 1.55;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        min-height: 22px;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--surface-muted);
        color: var(--muted);
        font-size: 12px;
      }

      .pill.success {
        background: #e8f7ef;
        color: var(--success);
      }

      .pill.failure {
        background: #fff0ed;
        color: var(--danger);
      }

      .pill.warning {
        background: #fff7e6;
        color: var(--warning);
      }

      .row-actions button {
        padding: 6px 10px;
        border-radius: 6px;
        font-size: 12px;
      }

      dialog {
        width: min(980px, calc(100vw - 32px));
        max-height: 88vh;
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 0;
        color: var(--text);
      }

      dialog::backdrop {
        background: rgba(15, 23, 42, 0.45);
      }

      .dialog-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        padding: 14px 16px;
        border-bottom: 1px solid var(--line);
      }

      .dialog-body {
        padding: 16px;
        overflow: auto;
        max-height: calc(88vh - 66px);
      }

      .message {
        border: 1px solid var(--line);
        border-radius: 8px;
        margin-bottom: 10px;
        overflow: hidden;
      }

      .message strong {
        display: block;
        padding: 8px 10px;
        background: var(--surface-muted);
      }

      pre {
        margin: 0;
        padding: 10px;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        line-height: 1.55;
      }

      .empty {
        padding: 22px;
        color: var(--muted);
      }

      @media (max-width: 980px) {
        header,
        .layout {
          display: grid;
          grid-template-columns: 1fr;
        }

        .toolbar,
        .metrics {
          grid-template-columns: 1fr 1fr;
        }
      }

      @media (max-width: 640px) {
        main {
          width: min(100vw - 20px, 1440px);
          padding-top: 14px;
        }

        .toolbar,
        .metrics {
          grid-template-columns: 1fr;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <div>
          <h1>LLM Gateway 交互索引</h1>
          <p>按员工查看最近的大模型请求、问题预览、回答预览、模型、token 和状态。读取完整上下文会写入审计记录。</p>
        </div>
        <p class="status-line" id="status">正在加载...</p>
      </header>

      <form class="toolbar" id="filters">
        <label>员工 ID
          <input name="employee_id" placeholder="例如 zephyr" autocomplete="off" />
        </label>
        <label>团队
          <input name="team_id" placeholder="例如 engineering" autocomplete="off" />
        </label>
        <label>状态
          <select name="status">
            <option value="">全部</option>
            <option value="success">success</option>
            <option value="failure">failure</option>
            <option value="pending">pending</option>
          </select>
        </label>
        <label>关键词
          <input name="q" placeholder="问题、回答、模型、request id" autocomplete="off" />
        </label>
        <label>数量
          <select name="limit">
            <option>50</option>
            <option>100</option>
            <option>200</option>
          </select>
        </label>
        <button type="submit">查询</button>
        <button class="secondary" type="button" id="reset">重置</button>
      </form>

      <section class="metrics" aria-label="汇总指标">
        <div class="metric"><span>请求数</span><strong id="metric-total">0</strong></div>
        <div class="metric"><span>成功</span><strong id="metric-success">0</strong></div>
        <div class="metric"><span>失败</span><strong id="metric-failure">0</strong></div>
        <div class="metric"><span>Token</span><strong id="metric-tokens">0</strong></div>
      </section>

      <div class="layout">
        <aside class="panel">
          <h2>员工概览</h2>
          <div class="employee-list" id="employees"></div>
        </aside>

        <section class="panel">
          <h2>最近交互</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>员工 / 团队</th>
                  <th>客户端</th>
                  <th>模型</th>
                  <th>状态</th>
                  <th>分类</th>
                  <th>Token</th>
                  <th>问题预览</th>
                  <th>回答预览</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody id="rows"></tbody>
            </table>
          </div>
        </section>
      </div>
    </main>

    <dialog id="detail-dialog">
      <div class="dialog-head">
        <div>
          <strong id="detail-title">交互详情</strong>
          <p>完整内容读取会记录审计日志。</p>
        </div>
        <button class="secondary" id="close-dialog" type="button">关闭</button>
      </div>
      <div class="dialog-body" id="detail-body"></div>
    </dialog>

    <script>
      var form = document.getElementById("filters");
      var statusEl = document.getElementById("status");
      var rowsEl = document.getElementById("rows");
      var employeesEl = document.getElementById("employees");
      var dialog = document.getElementById("detail-dialog");
      var detailBody = document.getElementById("detail-body");
      var detailTitle = document.getElementById("detail-title");

      function text(value) {
        return value === null || value === undefined || value === "" ? "-" : String(value);
      }

      function compact(value, max) {
        var raw = text(value);
        if (raw === "-") return raw;
        return raw.length > max ? raw.slice(0, max) + "..." : raw;
      }

      function number(value) {
        return new Intl.NumberFormat("en-US").format(value || 0);
      }

      function time(value) {
        if (!value) return "-";
        return new Intl.DateTimeFormat("zh-CN", {
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        }).format(new Date(value));
      }

      function pill(value) {
        var cls = value === "success" ? "success" : value === "failure" ? "failure" : value === "pending" ? "warning" : "";
        return '<span class="pill ' + cls + '">' + escapeHtml(text(value)) + "</span>";
      }

      function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, function (char) {
          return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char];
        });
      }

      function rowHtml(row) {
        var model = text(row.execution_model || row.routed_model || row.requested_model);
        var classify = [row.intent, row.difficulty, row.sensitivity, row.risk].filter(Boolean).join(" / ");
        return "<tr>" +
          "<td>" + time(row.created_at) + "<br><code>" + escapeHtml(compact(row.request_id, 18)) + "</code></td>" +
          "<td><strong>" + escapeHtml(text(row.employee_id)) + "</strong><br><span class='pill'>" + escapeHtml(text(row.team_id)) + "</span></td>" +
          "<td>" + escapeHtml(text(row.client_app)) + "</td>" +
          "<td><code>" + escapeHtml(model) + "</code><br><span class='pill'>" + escapeHtml(text(row.route_variant || row.routing_profile)) + "</span></td>" +
          "<td>" + pill(row.status) + "</td>" +
          "<td>" + escapeHtml(text(classify)) + "</td>" +
          "<td>" + number(row.total_tokens) + "<br><span class='pill'>in " + number(row.input_tokens) + " / out " + number(row.output_tokens) + "</span></td>" +
          "<td><div class='preview'>" + escapeHtml(compact(row.request_preview, 360)) + "</div></td>" +
          "<td><div class='preview'>" + escapeHtml(compact(row.response_preview, 360)) + "</div></td>" +
          "<td class='row-actions'><button type='button' data-request-id='" + escapeHtml(row.request_id) + "'>详情</button></td>" +
          "</tr>";
      }

      function employeeHtml(row) {
        return "<div class='employee-row' data-employee-id='" + escapeHtml(row.employee_id) + "'>" +
          "<strong><span>" + escapeHtml(row.employee_id) + "</span><span>" + number(row.total_requests) + "</span></strong>" +
          "<div class='meta-line'><span>" + escapeHtml(row.team_id) + "</span><span>" + number(row.total_tokens) + " tokens</span></div>" +
          "<div class='meta-line'><span>success " + number(row.success_requests) + "</span><span>failure " + number(row.failure_requests) + "</span></div>" +
          "</div>";
      }

      function queryString() {
        var data = new FormData(form);
        var params = new URLSearchParams();
        data.forEach(function (value, key) {
          if (String(value).trim()) params.set(key, String(value).trim());
        });
        return params.toString();
      }

      async function load() {
        statusEl.textContent = "正在加载...";
        var response = await fetch("/admin/api/interactions?" + queryString(), { cache: "no-store" });
        if (!response.ok) throw new Error("加载失败: HTTP " + response.status);
        var data = await response.json();
        document.getElementById("metric-total").textContent = number(data.summary.total_requests);
        document.getElementById("metric-success").textContent = number(data.summary.success_requests);
        document.getElementById("metric-failure").textContent = number(data.summary.failure_requests);
        document.getElementById("metric-tokens").textContent = number(data.summary.total_tokens);
        employeesEl.innerHTML = data.summary.employees.length ? data.summary.employees.map(employeeHtml).join("") : "<div class='empty'>暂无员工记录</div>";
        rowsEl.innerHTML = data.rows.length ? data.rows.map(rowHtml).join("") : "<tr><td colspan='10' class='empty'>暂无交互记录</td></tr>";
        statusEl.textContent = "已加载 " + data.rows.length + " 条，更新时间 " + new Date().toLocaleTimeString("zh-CN");
      }

      async function showDetail(requestId) {
        detailTitle.textContent = "交互详情 " + requestId;
        detailBody.innerHTML = "<p>正在读取完整上下文...</p>";
        dialog.showModal();
        var response = await fetch("/admin/api/interactions/" + encodeURIComponent(requestId) + "?include_content=true", { cache: "no-store" });
        if (!response.ok) {
          detailBody.innerHTML = "<p>读取失败: HTTP " + response.status + "</p>";
          return;
        }
        var detail = await response.json();
        var blocks = [];
        blocks.push("<div class='message'><strong>元数据</strong><pre>" + escapeHtml(JSON.stringify({
          employee_id: detail.employee_id,
          team_id: detail.team_id,
          client_app: detail.client_app,
          requested_model: detail.requested_model,
          routed_model: detail.routed_model,
          execution_model: detail.execution_model,
          status: detail.status,
          intent: detail.intent,
          sensitivity: detail.sensitivity,
          risk: detail.risk,
          total_tokens: detail.total_tokens,
          created_at: detail.created_at
        }, null, 2)) + "</pre></div>");
        if (Array.isArray(detail.messages)) {
          detail.messages.forEach(function (message) {
            blocks.push("<div class='message'><strong>" + escapeHtml(message.sequence + " / " + message.role) + "</strong><pre>" + escapeHtml(JSON.stringify(message.content, null, 2)) + "</pre></div>");
          });
        }
        if (detail.response) {
          blocks.push("<div class='message'><strong>response</strong><pre>" + escapeHtml(JSON.stringify(detail.response, null, 2)) + "</pre></div>");
        }
        if (detail.error) {
          blocks.push("<div class='message'><strong>error</strong><pre>" + escapeHtml(JSON.stringify(detail.error, null, 2)) + "</pre></div>");
        }
        detailBody.innerHTML = blocks.join("");
      }

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        load().catch(function (error) {
          statusEl.textContent = error.message;
        });
      });

      document.getElementById("reset").addEventListener("click", function () {
        form.reset();
        load().catch(function (error) {
          statusEl.textContent = error.message;
        });
      });

      employeesEl.addEventListener("click", function (event) {
        var target = event.target;
        if (!target || !target.closest) return;
        var row = target.closest("[data-employee-id]");
        if (!row) return;
        form.elements.employee_id.value = row.getAttribute("data-employee-id");
        load().catch(function (error) {
          statusEl.textContent = error.message;
        });
      });

      rowsEl.addEventListener("click", function (event) {
        var target = event.target;
        if (!target || !target.closest) return;
        var button = target.closest("[data-request-id]");
        if (!button) return;
        showDetail(button.getAttribute("data-request-id")).catch(function (error) {
          detailBody.innerHTML = "<p>" + escapeHtml(error.message) + "</p>";
        });
      });

      document.getElementById("close-dialog").addEventListener("click", function () {
        dialog.close();
      });

      load().catch(function (error) {
        statusEl.textContent = error.message;
      });
    </script>
  </body>
</html>`;
}
