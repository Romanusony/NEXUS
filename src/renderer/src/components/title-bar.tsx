import logoUrl from '@assets/branding/app-icon/nexus-icone.svg'

export function TitleBar(): React.JSX.Element {
  return (
    <header className="drag-region flex h-10 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3 pr-36">
      <img src={logoUrl} alt="" className="size-5 rounded-[5px]" />
      <span className="text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">
        NEXUS
      </span>
    </header>
  )
}
