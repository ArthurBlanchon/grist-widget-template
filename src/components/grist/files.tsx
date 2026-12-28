import { useEffect, useRef, useState } from "react"

import { useGrist, useMessages, type GristColumnarTable } from "grist-widget-sdk"

import { buttonVariants } from "@/components/ui/button"
import { FileTextIcon } from "lucide-react"

import { filesMessages } from "@/components/grist/files-messages"

/** A file as a widget shows it: its object URL and type once fetched, or why not. */
export type Loaded = { state: "loading" } | { state: "ready"; url: string; type: string; address?: string } | { state: "error" }

export type Kind = "image" | "pdf" | "other"

export function kindOf(type: string): Kind {
  if (type.startsWith("image/")) return "image"
  // A frame without an origin (a widget saved in the document) shows no PDF: the browser runs no plugin there.
  if (type === "application/pdf" && window.origin !== "null") return "pdf"
  return "other"
}

type Fetch = (id: number) => Promise<{ blob: Blob; contentType: string; address?: string }>

/**
 * The files `ids` name, fetched once each and kept as object URLs for the
 * widget's life; they are revoked when it unmounts.
 */
export function useFiles(fetchBlob: Fetch, ids: readonly number[]): ReadonlyMap<number, Loaded> {
  const [files, setFiles] = useState<ReadonlyMap<number, Loaded>>(new Map())
  const started = useRef(new Set<number>())
  const urls = useRef<string[]>([])
  const key = ids.join(",")

  useEffect(() => {
    for (const id of key ? key.split(",").map(Number) : []) {
      if (started.current.has(id)) continue
      started.current.add(id)
      setFiles((m) => new Map(m).set(id, { state: "loading" }))
      fetchBlob(id).then(
        ({ blob, contentType, address }) => {
          const url = URL.createObjectURL(blob)
          urls.current.push(url)
          setFiles((m) => new Map(m).set(id, { state: "ready", url, type: contentType, address }))
        },
        () => setFiles((m) => new Map(m).set(id, { state: "error" })),
      )
    }
  }, [fetchBlob, key])

  useEffect(() => {
    const made = urls.current
    return () => made.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  return files
}

/**
 * The files this page sent to the document, by id: shown and named from the file itself, wherever they are drawn.
 * With access rules, Grist may refuse them to the person who sent them until a cell holds them.
 */
export const sent = new Map<number, File>()

/** The files whose names are asked one by one at the same time. */
const ASKED_AT_ONCE = 4

/**
 * Each file's name, "File 12" until it is known, or when Grist refuses it. They come from Grist's attachments table,
 * read when `ids` change. In a document with access rules, only its owner can read that table: for anyone
 * else, each file is asked for by itself, once. `ids` are the files on screen.
 */
export function useFileNames(ids: readonly number[]): (id: number) => string {
  const { fetchRows, fetchWithAuth } = useGrist()
  const t = useMessages(filesMessages)
  const [names, setNames] = useState<ReadonlyMap<number, string>>(new Map())
  const asked = useRef(new Set<number>())
  const key = ids.join(",")
  useEffect(() => {
    if (!key) return
    const learn = (read: readonly (readonly [number, unknown])[]) =>
      setNames((known) => new Map([...known, ...read.filter((one): one is [number, string] => typeof one[1] === "string")]))
    const ask = async (id: number) => {
      const answer = await fetchWithAuth(`/attachments/${id}`)
      if (answer.ok) learn([[id, ((await answer.json()) as { fileName?: unknown }).fileName]])
    }
    const read = async () => {
      // By column: a file has no more to read than its name.
      const table = await fetchRows("_grist_Attachments", { columnar: true }).catch((): GristColumnarTable => ({ id: [] }))
      const listed = table.id as number[]
      learn(listed.map((id, i) => [id, table.fileName?.[i]] as const))
      const left = key.split(",").map(Number).filter((id) => !listed.includes(id) && !sent.has(id) && !asked.current.has(id))
      for (const id of left) asked.current.add(id)
      const oneByOne = async () => {
        for (let id = left.shift(); id !== undefined; id = left.shift()) await ask(id).catch(() => undefined)
      }
      for (let i = 0; i < ASKED_AT_ONCE; i++) void oneByOne()
    }
    void read()
  }, [fetchRows, fetchWithAuth, key])
  return (id) => names.get(id) ?? sent.get(id)?.name ?? t("fileUnnamed", { id })
}

/** One file, large: an image, a PDF in the page, or a link to download what can't be shown. */
export function FilePreview({ file, name }: { file: Loaded | undefined; name: string }) {
  const t = useMessages(filesMessages)
  if (!file || file.state === "loading") return <p className="text-sm text-muted-foreground">{t("loading")}</p>
  if (file.state === "error") return <p className="text-sm text-destructive">{t("fileFailed", { name })}</p>
  const kind = kindOf(file.type)
  // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment the widget fetched
  if (kind === "image") return <img src={file.url} alt={name} className="max-h-full max-w-full object-contain" />
  // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment the widget fetched
  if (kind === "pdf") return <iframe src={file.url} title={name} className="size-full rounded-lg" />
  return (
    <div className="flex flex-col items-center gap-2 p-4 text-center">
      <p className="text-sm">{t("fileNoPreview", { name })}</p>
      <a
        className={buttonVariants({ size: "sm" })}
        // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment the widget fetched
        href={file.url}
        download={name}
        data-address={file.address}
      >
        {t("fileDownload", { name })}
      </a>
    </div>
  )
}

/** One file, small and square: the image itself, or what it is in a word. */
export function FileThumb({ file, name }: { file: Loaded | undefined; name: string }) {
  const t = useMessages(filesMessages)
  // An image that the browser can't draw: a TIFF, a file cut short.
  const [broken, setBroken] = useState<string | null>(null)
  const box = "flex aspect-square w-full items-center justify-center overflow-hidden rounded-md bg-muted"
  if (file?.state === "ready" && kindOf(file.type) === "image" && broken !== file.url) {
    return (
      <span className={box}>
        <img
          // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment the widget fetched
          src={file.url}
          alt=""
          onError={() => setBroken(file.url)}
          className="size-full object-cover"
        />
      </span>
    )
  }
  // What it is in a word: its state, or its extension (PDF, XLSX).
  const ready = file?.state === "ready"
  const extension = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase()
  const label = !file || file.state === "loading" ? t("loading") : file.state === "error" ? t("fileFailedShort") : kindOf(file.type) === "pdf" ? "PDF" : (extension ?? t("fileShort"))
  return (
    <span className={`${box} flex-col gap-1 text-muted-foreground`}>
      {ready ? <FileTextIcon className="size-5" aria-hidden /> : null}
      <span className="max-w-full truncate px-2 text-xs" title={name}>
        {label}
      </span>
    </span>
  )
}
