import * as XLSX from "xlsx";

function templateWorkbook() {
  const headers = ["ISBN(必填)", "书名", "作者", "出版社", "机审结果", "出版时间", "装帧", "封面图"];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "导入模板");
  return wb;
}

export async function getImportTemplate({ req }) {
  const taskType = String(req.query.taskType || "").toUpperCase();
  const source = String(req.query.source || "").toUpperCase();

  const allowedTaskTypes = ["ORDER", "PHYSICAL"];
  const allowedSources = ["RBS", "ERP", "PHYSICAL"];
  if (!allowedTaskTypes.includes(taskType)) {
    return { status: 400, body: { error: "invalid taskType" } };
  }
  if (!allowedSources.includes(source)) {
    return { status: 400, body: { error: "invalid source" } };
  }

  const wb = templateWorkbook();
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `${taskType}-${source}-导入模板.xlsx`;

  return {
    status: 200,
    file: {
      buffer: out,
      filename,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  };
}
