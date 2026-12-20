function trainingForm(people, open, submit) {
  if (!people.length) return open("Training", "No eligible employees.");
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  open(
    "Assign training",
    "<label>Employee<select name=i required>" +
      people
        .map(
          (p) =>
            '<option value="' +
            p.i +
            '">' +
            esc(p.name) +
            " · " +
            esc(p.team) +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      '<label>Programme title<input name=title required maxlength=100></label><label>Due date<input type=date name=due required min="' +
      today +
      '"></label><label>Lesson<textarea name=content maxlength=900 required rows=4></textarea></label>' +
      '<h3>Knowledge check</h3><label>Question<input name=question required maxlength=200></label><label>Option A<input name=a required maxlength=100></label><label>Option B<input name=b required maxlength=100></label><label>Correct answer<select name=key required><option value="">Select answer</option><option value=1>A</option><option value=2>B</option></select></label>',
    "Assign training",
    (v) => submit({ ...v, i: +v.i, action: "train" }),
  );
}
function paper(title, body, open) {
  const cert = title === "Certificate of completion";
  const parts = body.split("\n").map(esc);
  const content = cert
    ? "<div class=award><div class=seal>★</div><h3>" +
      esc(title) +
      "</h3><p>Presented to</p><strong>" +
      parts[0] +
      "</strong><p>" +
      parts[1] +
      "</p><p>For successfully completing</p><b>" +
      parts[2] +
      "</b><p>" +
      parts[3] +
      "</p><small>" +
      parts[4] +
      "</small></div>"
    : "<h3>" + esc(title) + "</h3><div class=prose>" + esc(body) + "</div>";
  open(
    title,
    "<article class=paper><div class=mast>factori.com<span>PEOPLE OPERATIONS</span></div>" +
      content +
      "<div class=stamp>Bengaluru &nbsp; / &nbsp; Independent demo · Sample only</div></article>" +
      btn("Print / Save PDF", "window.print()", "primary"),
  );
}
function award(p, title, date, open, ref) {
  paper(
    "Certificate of completion",
    [
      p.name,
      p.role + " · " + p.id,
      title,
      "Score 100% · " + date,
      "Record " + p.id + "-" + ref,
    ].join("\n"),
    open,
  );
}
const paperStyle = document.createElement("style");
paperStyle.textContent = `
.paper{font:15px/1.6 Arial,sans-serif;color:#132f4b;border:1px solid #cdd8e4;border-top:7px solid #102e51;padding:6%;margin:16px 0;overflow-wrap:anywhere}
.paper .mast,.paper .stamp{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap}
.paper .mast{font:bold 22px Arial;color:#0c315e;border-bottom:2px solid #d5a437;padding-bottom:18px}
.paper .mast span,.paper .stamp,.paper small{font:11px Arial;color:#486481;letter-spacing:1px}
.paper .stamp{border-top:1px solid #bdccdc;padding-top:16px;margin-top:36px}
.paper h3{font:normal 30px Georgia,serif;margin:32px 0;color:#0c315e}
.paper .prose{white-space:pre-wrap;line-height:1.85}
.award{text-align:center;padding:8% 0}.award strong{font:italic 34px Georgia,serif;color:#174f97}.award b{font-size:21px}
.award p{font:15px Arial;color:#425976;margin:22px 0}
.seal{display:inline-block;border:4px double #bc8c1d;border-radius:50%;font-size:28px;color:#bc8c1d;width:54px;line-height:46px}
@page{size:A4;margin:15mm}
@media print{
html:has(.paper),body:has(.paper){overflow:visible!important;height:auto!important;margin:0!important;padding:0!important;background:white!important;display:block!important}
body:has(.paper)>*:not(dialog){display:none!important}
dialog[open]:has(.paper){position:static!important;display:block!important;width:100%!important;max-width:none!important;height:auto!important;max-height:none!important;padding:0!important;margin:0!important;overflow:visible!important;box-shadow:none!important;border:none!important}
dialog:has(.paper)>*:not(form),dialog:has(.paper) button{display:none!important}
dialog::backdrop{background:transparent!important}
.paper{margin:0;min-height:254mm;display:flex;flex-direction:column;box-sizing:border-box;padding:13mm;print-color-adjust:exact}
.paper .stamp{margin-top:auto}.paper .mast{margin-bottom:12mm}.paper .prose{padding-bottom:10mm}
.award strong{font-size:42px}.award h3{font-size:38px}
}`;
document.head.append(paperStyle);
