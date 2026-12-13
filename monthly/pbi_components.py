"""Build a two-page Power BI project. Run from the repository root."""

from pathlib import Path
import json, csv, uuid, hashlib

root = Path("PowerBI")
model = root / "MonthlyOps.SemanticModel"
report = root / "MonthlyOps.Report"
base = report / "definition"
url = "https://developer.microsoft.com/json-schemas/fabric/item/"


def save(path, obj):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf8")


def schema(name, version="2.0.0"):
    return {"$schema": url + f"report/definition/{name}/{version}/schema.json"}


save(
    root / "MonthlyOps.pbip",
    {
        "version": "1.0",
        "artifacts": [{"report": {"path": report.name}}],
        "settings": {"enableAutoRecovery": True},
    },
)
save(model / "definition.pbism", {"version": "1.0", "settings": {}})
save(
    report / "definition.pbir",
    {"version": "4.0", "datasetReference": {"byPath": {"path": "../" + model.name}}},
)
save(
    base / "version.json",
    {
        "$schema": url + "report/definition/versionMetadata/1.0.0/schema.json",
        "version": "2.0.0",
    },
)
save(
    base / "report.json",
    {
        **schema("report"),
        "themeCollection": {
            "baseTheme": {
                "name": "CY24SU10",
                "reportVersionAtImport": "5.59",
                "type": "SharedResources",
            }
        },
        "settings": {
            "useStylableVisualContainerHeader": True,
            "exportDataMode": "AllowSummarized",
        },
    },
)
tables = []
names = {}


def table(name, file, cols):
    columns = []
    mappings = []
    for spec in cols.split():
        key, cn, typ = spec.split(":")
        names[name, key] = cn
        dtype, mtype = {
            "i": ("int64", "Int64.Type"),
            "n": ("double", "type number"),
            "s": ("string", "type text"),
        }[typ]
        columns.append(
            dict(
                name=key,
                dataType=dtype,
                sourceColumn=key,
                summarizeBy="none",
                **({"formatString": "0.00"} if typ == "n" else {}),
            )
        )
        mappings.append('{"' + key + '", ' + mtype + "}")
    path = Path(file).resolve()
    with path.open(encoding="utf-8-sig") as f:
        assert set(c["name"] for c in columns) <= set(next(csv.reader(f)))
    expr = [
        "let",
        f'    Source = Csv.Document(File.Contents("{path}"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),',
        "    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),",
        "    Selected = Table.SelectColumns(Headers, {"
        + ", ".join('"' + c["name"] + '"' for c in columns)
        + "}),",
        "    Typed = Table.TransformColumnTypes(Selected, {"
        + ", ".join(mappings)
        + '}, "en-US")',
        "in",
        "    Typed",
    ]
    t = dict(
        name=name,
        columns=columns,
        partitions=[
            dict(name=name, mode="import", source=dict(type="m", expression=expr))
        ],
        measures=[],
    )
    tables.append(t)
    return t


def lit(v):
    s = (
        "'" + v.replace("'", "''") + "'"
        if isinstance(v, str)
        else str(v).lower()
        if isinstance(v, bool)
        else str(v) + "D"
    )
    return {"expr": {"Literal": {"Value": s}}}


def color(c):
    return {"solid": {"color": lit(c)}}


def obj(**props):
    return [{"properties": props}]


def field(ref):
    table, key = ref.split(".", 1)
    kind = "Measure" if " " in key else "Column"
    return {kind: {"Expression": {"SourceRef": {"Entity": table}}, "Property": key}}


def projection(ref):
    return dict(
        field=field(ref), queryRef=ref, displayName=names[tuple(ref.split(".", 1))]
    )


pages = ["a01c230001e123450001", "a01c230001e123450002"]
save(
    base / "pages/pages.json",
    {
        **schema("pagesMetadata", "1.0.0"),
        "pageOrder": pages,
        "activePageName": pages[0],
    },
)


def page(i, title):
    global folder, idx
    idx = 0
    folder = base / "pages" / pages[i]
    save(
        folder / "page.json",
        {
            **schema("page"),
            "name": pages[i],
            "displayName": title,
            "displayOption": "FitToPage",
            "width": 1440,
            "height": 860,
            "objects": {"background": obj(color=color("#EEF3F5"), transparency=lit(0))},
        },
    )


def visual(kind, title, x, y, w, h, roles=None, sort=None, objects=None, header=False):
    global idx
    idx += 1
    ident = hashlib.sha1((folder.name + str(idx)).encode()).hexdigest()[:20]
    style = {
        "background": obj(
            show=lit(True),
            color=color("#103C46" if header else "#FFFFFF"),
            transparency=lit(0),
        ),
        "border": obj(show=lit(True), color=color("#D8E3E6"), radius=lit(9)),
    }
    if title:
        style["title"] = obj(
            show=lit(True),
            text=lit(title),
            fontSize=lit(13),
            bold=lit(True),
            fontColor=color("#153F47"),
            alignment=lit("left"),
        )
    v = dict(
        visualType=kind, visualContainerObjects=style, drillFilterOtherVisuals=True
    )
    if roles:
        q = {
            "queryState": {
                r: {"projections": [projection(k) for k in fields]}
                for r, fields in roles.items()
            }
        }
        if sort:
            q["sortDefinition"] = {
                "sort": [{"field": field(sort[0]), "direction": sort[1]}]
            }
        v["query"] = q
    if objects:
        v["objects"] = objects
    save(
        folder / "visuals" / ident / "visual.json",
        {
            **schema("visualContainer", "2.1.0"),
            "name": ident,
            "position": dict(
                x=x, y=y, width=w, height=h, z=idx * 1000, tabOrder=idx * 1000
            ),
            "visual": v,
        },
    )


def textblock(x, y, w, h, lines, dark=False):
    ps = [
        dict(
            textRuns=[
                dict(
                    value=t,
                    textStyle=dict(
                        fontSize=str(size) + "pt",
                        fontWeight="bold" if size >= 14 else "normal",
                        color=c,
                        fontFamily="Segoe UI",
                    ),
                )
            ]
        )
        for t, size, c in lines
    ]
    visual(
        "textbox", "", x, y, w, h, objects={"general": obj(paragraphs=ps)}, header=dark
    )


def heading(title, subtitle):
    textblock(
        16, 12, 1408, 78, [(title, 20, "#FFFFFF"), (subtitle, 12, "#B9E7E3")], True
    )


def card(title, ref, x, y, w):
    visual(
        "card",
        title,
        x,
        y,
        w,
        104,
        {"Values": [ref]},
        objects={
            "labels": obj(
                labelDisplayUnits=lit(1), fontSize=lit(25), color=color("#007C74")
            ),
            "categoryLabels": obj(show=lit(False)),
        },
    )


def slicer(title, ref, x, y, w):
    visual(
        "slicer",
        title,
        x,
        y,
        w,
        90,
        {"Values": [ref]},
        objects={"data": obj(mode=lit("Dropdown")), "header": obj(show=lit(False))},
    )


def chart(kind, title, x, y, w, h, category, metric, sort, accent="#008A80"):
    visual(
        kind,
        title,
        x,
        y,
        w,
        h,
        {"Category": [category], "Y": [metric]},
        sort,
        {
            "dataPoint": obj(defaultColor=color(accent)),
            "categoryAxis": obj(showAxisTitle=lit(False), axisType=lit("Categorical")),
            "valueAxis": obj(showAxisTitle=lit(False)),
        },
    )


def grid(title, x, y, w, h, fields, sort):
    visual(
        "tableEx",
        title,
        x,
        y,
        w,
        h,
        {"Values": fields},
        sort,
        {
            "grid": obj(rowPadding=lit(4)),
            "columnHeaders": obj(
                fontColor=color("#14414B"), backColor=color("#E5F3F2"), fontSize=lit(11)
            ),
            "values": obj(fontSize=lit(11)),
        },
    )
