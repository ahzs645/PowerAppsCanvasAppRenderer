import React from 'react';
import { Button as FluentButton, Input, Textarea, Dropdown, Option } from '@fluentui/react-components';
import { useTextScale } from '../../context/TextScaleContext';
import { choicesOf, choiceText, defaultChoice, defaultChoices } from '../../utils/choices';
import {
    AddCircleRegular,
    AddRegular,
    AirplaneRegular,
    AlertOffRegular,
    AlertRegular,
    AppsRegular,
    ArrowClockwiseRegular,
    ArrowDownRegular,
    ArrowDownloadRegular,
    ArrowEnterRegular,
    ArrowExportRegular,
    ArrowLeftRegular,
    ArrowResetRegular,
    ArrowRightRegular,
    ArrowSortRegular,
    ArrowUpRegular,
    ArrowUploadRegular,
    AttachRegular,
    BarcodeScannerRegular,
    BeakerRegular,
    BluetoothRegular,
    BookRegular,
    BookmarkRegular,
    BriefcaseRegular,
    BuildingRegular,
    BuildingShopRegular,
    CalculatorRegular,
    CalendarLtrRegular,
    CalendarRegular,
    CameraRegular,
    CaretDownRegular,
    CaretLeftRegular,
    CaretRightRegular,
    CaretUpRegular,
    CartRegular,
    ChatRegular,
    CheckmarkCircleRegular,
    CheckmarkRegular,
    ChevronDownRegular,
    ChevronLeftRegular,
    ChevronRightRegular,
    ChevronUpRegular,
    CircleRegular,
    ClipboardPasteRegular,
    ClipboardRegular,
    ClipboardTaskRegular,
    ClockRegular,
    ColorRegular,
    CommentRegular,
    CompassNorthwestRegular,
    ComposeRegular,
    ContactCardRegular,
    CopyRegular,
    CropRegular,
    CursorRegular,
    CutRegular,
    DataBarVerticalRegular,
    DataHistogramRegular,
    DataPieRegular,
    DeleteRegular,
    DismissCircleRegular,
    DismissRegular,
    DocumentAddRegular,
    DocumentPdfRegular,
    DocumentRegular,
    DrinkCoffeeRegular,
    EditRegular,
    EmojiRegular,
    EraserRegular,
    ErrorCircleRegular,
    EyeOffRegular,
    EyeRegular,
    FilterRegular,
    FireRegular,
    FlagRegular,
    FlashRegular,
    FolderOpenRegular,
    FolderRegular,
    FoodRegular,
    FullScreenMaximizeRegular,
    FullScreenMinimizeRegular,
    GiftRegular,
    GlassesRegular,
    GlobeRegular,
    HandRightRegular,
    HeadphonesRegular,
    HeartRegular,
    HomeRegular,
    ImageMultipleRegular,
    ImageRegular,
    InfoRegular,
    KeyRegular,
    KeyboardRegular,
    LaptopRegular,
    LibraryRegular,
    LightbulbRegular,
    LinkRegular,
    ListRegular,
    LocationRegular,
    LockClosedRegular,
    LockOpenRegular,
    MailRegular,
    MapRegular,
    MicRegular,
    MoneyRegular,
    MoreHorizontalRegular,
    MusicNote2Regular,
    NavigationRegular,
    NotepadRegular,
    OpenRegular,
    OrganizationRegular,
    PaintBrushRegular,
    PanelLeftRegular,
    PanelRightRegular,
    PauseRegular,
    PeopleRegular,
    PersonAddRegular,
    PersonRegular,
    PhoneLaptopRegular,
    PhoneRegular,
    PinRegular,
    PlayRegular,
    PowerRegular,
    PrintRegular,
    ProhibitedRegular,
    QrCodeRegular,
    QuestionCircleRegular,
    RecordRegular,
    RewindRegular,
    RocketRegular,
    SaveRegular,
    ScanRegular,
    SearchRegular,
    SendRegular,
    SettingsRegular,
    ShareRegular,
    ShieldRegular,
    SignOutRegular,
    Speaker2Regular,
    SpeakerMuteRegular,
    SquareRegular,
    StarRegular,
    StopRegular,
    SubtractCircleRegular,
    SubtractRegular,
    TableRegular,
    TabletRegular,
    TagRegular,
    TargetRegular,
    TextBulletListRegular,
    TextFontRegular,
    ThumbDislikeRegular,
    ThumbLikeRegular,
    ToolboxRegular,
    TriangleRegular,
    TrophyRegular,
    VehicleCarRegular,
    VehicleSubwayRegular,
    VideoRegular,
    VoicemailRegular,
    WalletRegular,
    WarningRegular,
    WeatherMoonRegular,
    WeatherRainRegular,
    WeatherSunnyRegular,
    Wifi1Regular,
    WrenchRegular,
    ZoomInRegular,
    ZoomOutRegular,
    ThumbLikeFilled, ArrowUndoRegular, RibbonRegular, HeartPulseRegular, CircleHalfFillRegular, TaskListSquareLtrRegular, NumberSymbolRegular,
} from '@fluentui/react-icons';
import { ImageUpload } from './ImageUpload';
import { safeHtml } from '../../utils/html';

// Maps Power Apps `Icon.*` enum names (and common synonyms) to Fluent UI icons.
// Keys are bare, lowercased names; the renderers also try the `icon.`-stripped
// form, so both `Icon.Add` and a raw `Add` resolve here. Expanded from the
// 14-icon stub to mirror the built-in Power Apps icon set.
const ICON_MAP: Record<string, React.FC<any>> = {
    // --- Editing / actions ---
    add: AddRegular,
    adddocument: DocumentAddRegular,
    addlibrary: LibraryRegular,
    cancel: DismissRegular,
    cancelbadge: DismissCircleRegular,
    edit: EditRegular,
    check: CheckmarkRegular,
    checkbadge: CheckmarkCircleRegular,
    search: SearchRegular,
    filter: FilterRegular,
    filterflat: FilterRegular,
    filterflatfilled: FilterRegular,
    sort: ArrowSortRegular,
    reload: ArrowClockwiseRegular,
    sync: ArrowClockwiseRegular,
    trash: DeleteRegular,
    delete: DeleteRegular,
    save: SaveRegular,
    download: ArrowDownloadRegular,
    upload: ArrowUploadRegular,
    publish: ArrowUploadRegular,
    copy: CopyRegular,
    cut: CutRegular,
    paste: ClipboardPasteRegular,
    like: ThumbLikeRegular,
    thumbsupfilled: ThumbLikeFilled,
    undo: ArrowUndoRegular,
    ribbon: RibbonRegular,
    health: HeartPulseRegular,
    halffilledcircle: CircleHalfFillRegular,
    listscrollwatchlist: TaskListSquareLtrRegular,
    trendinghashtag: NumberSymbolRegular,
    likedislike: ThumbLikeRegular,
    dislike: ThumbDislikeRegular,
    crop: CropRegular,
    pin: PinRegular,
    cleardrawing: EraserRegular,
    erase: EraserRegular,
    draw: ComposeRegular,
    compose: ComposeRegular,
    reset: ArrowResetRegular,
    blocked: ProhibitedRegular,
    // --- Navigation / layout ---
    expandview: FullScreenMaximizeRegular,
    collapseview: FullScreenMinimizeRegular,
    home: HomeRegular,
    hamburger: NavigationRegular,
    settings: SettingsRegular,
    gear: SettingsRegular,
    more: MoreHorizontalRegular,
    waffle: AppsRegular,
    apps: AppsRegular,
    dockleft: PanelLeftRegular,
    dockright: PanelRightRegular,
    chevronleft: ChevronLeftRegular,
    chevronright: ChevronRightRegular,
    chevronup: ChevronUpRegular,
    chevrondown: ChevronDownRegular,
    nextarrow: ArrowRightRegular,
    backarrow: ArrowLeftRegular,
    arrowright: ArrowRightRegular,
    arrowleft: ArrowLeftRegular,
    arrowup: ArrowUpRegular,
    arrowdown: ArrowDownRegular,
    caratleft: CaretLeftRegular,
    caratright: CaretRightRegular,
    caratup: CaretUpRegular,
    caratdown: CaretDownRegular,
    open: OpenRegular,
    openinnewwindow: OpenRegular,
    export: ArrowExportRegular,
    import: ArrowEnterRegular,
    signout: SignOutRegular,
    logout: SignOutRegular,
    power: PowerRegular,
    // --- Status / symbols ---
    bookmark: BookmarkRegular,
    bookmarkfilled: BookmarkRegular,
    flag: FlagRegular,
    tag: TagRegular,
    lightningbolt: FlashRegular,
    flash: FlashRegular,
    horizontalline: SubtractRegular,
    verticalline: SubtractRegular,
    star: StarRegular,
    starfilled: StarRegular,
    heart: HeartRegular,
    emoji: EmojiRegular,
    emojihappy: EmojiRegular,
    help: QuestionCircleRegular,
    question: QuestionCircleRegular,
    information: InfoRegular,
    info: InfoRegular,
    warning: WarningRegular,
    error: ErrorCircleRegular,
    checkmarkcircle: CheckmarkCircleRegular,
    addcircle: AddCircleRegular,
    removecircle: SubtractCircleRegular,
    remove: SubtractRegular,
    subtract: SubtractRegular,
    minus: SubtractRegular,
    // --- People ---
    people: PeopleRegular,
    person: PersonRegular,
    adduser: PersonAddRegular,
    edituser: PersonRegular,
    contact: ContactCardRegular,
    organization: OrganizationRegular,
    // --- Devices ---
    phone: PhoneRegular,
    mobile: PhoneRegular,
    laptop: LaptopRegular,
    devices: PhoneLaptopRegular,
    tablet: TabletRegular,
    keyboard: KeyboardRegular,
    calculator: CalculatorRegular,
    printer: PrintRegular,
    print: PrintRegular,
    bluetooth: BluetoothRegular,
    wifi: Wifi1Regular,
    scan: ScanRegular,
    qrcode: QrCodeRegular,
    barcodescan: BarcodeScannerRegular,
    // --- Media ---
    camera: CameraRegular,
    video: VideoRegular,
    microphone: MicRegular,
    mute: SpeakerMuteRegular,
    speaker: Speaker2Regular,
    sound: Speaker2Regular,
    music: MusicNote2Regular,
    play: PlayRegular,
    pause: PauseRegular,
    stop: StopRegular,
    record: RecordRegular,
    rewind: RewindRegular,
    image: ImageRegular,
    photo: ImageRegular,
    images: ImageMultipleRegular,
    headphones: HeadphonesRegular,
    voicemail: VoicemailRegular,
    // --- Communication ---
    message: ChatRegular,
    post: SendRegular,
    send: SendRegular,
    email: MailRegular,
    mail: MailRegular,
    comment: CommentRegular,
    share: ShareRegular,
    bell: AlertRegular,
    alarm: AlertRegular,
    notification: AlertRegular,
    belloff: AlertOffRegular,
    // --- Time ---
    calendar: CalendarRegular,
    calendarblank: CalendarLtrRegular,
    clock: ClockRegular,
    history: ClockRegular,
    // --- Places / travel ---
    globe: GlobeRegular,
    world: GlobeRegular,
    location: LocationRegular,
    map: MapRegular,
    compass: CompassNorthwestRegular,
    building: BuildingRegular,
    office: BuildingRegular,
    shop: BuildingShopRegular,
    store: BuildingShopRegular,
    car: VehicleCarRegular,
    train: VehicleSubwayRegular,
    airplane: AirplaneRegular,
    flight: AirplaneRegular,
    food: FoodRegular,
    restaurant: FoodRegular,
    coffee: DrinkCoffeeRegular,
    // --- Weather ---
    weather: WeatherSunnyRegular,
    sun: WeatherSunnyRegular,
    moon: WeatherMoonRegular,
    rain: WeatherRainRegular,
    // --- Commerce ---
    cart: CartRegular,
    shoppingcart: CartRegular,
    money: MoneyRegular,
    currency: MoneyRegular,
    wallet: WalletRegular,
    gift: GiftRegular,
    trophy: TrophyRegular,
    // --- Security ---
    key: KeyRegular,
    lock: LockClosedRegular,
    lockopen: LockOpenRegular,
    unlock: LockOpenRegular,
    shield: ShieldRegular,
    view: EyeRegular,
    eye: EyeRegular,
    hide: EyeOffRegular,
    // --- Files / data ---
    folder: FolderRegular,
    folderopen: FolderOpenRegular,
    document: DocumentRegular,
    file: DocumentRegular,
    documentpdf: DocumentPdfRegular,
    pdf: DocumentPdfRegular,
    clipboard: ClipboardRegular,
    task: ClipboardTaskRegular,
    notebook: NotepadRegular,
    book: BookRegular,
    table: TableRegular,
    list: ListRegular,
    listbullet: TextBulletListRegular,
    detaillist: TextBulletListRegular,
    attach: AttachRegular,
    link: LinkRegular,
    barchart: DataBarVerticalRegular,
    piechart: DataPieRegular,
    histogram: DataHistogramRegular,
    trending: DataHistogramRegular,
    // --- Tools / misc ---
    tools: WrenchRegular,
    wrench: WrenchRegular,
    toolbox: ToolboxRegular,
    fire: FireRegular,
    lightbulb: LightbulbRegular,
    idea: LightbulbRegular,
    zoomin: ZoomInRegular,
    zoomout: ZoomOutRegular,
    hand: HandRightRegular,
    cursor: CursorRegular,
    target: TargetRegular,
    rocket: RocketRegular,
    beaker: BeakerRegular,
    briefcase: BriefcaseRegular,
    glasses: GlassesRegular,
    paint: PaintBrushRegular,
    color: ColorRegular,
    font: TextFontRegular,
    text: TextFontRegular,
    // --- Shapes ---
    circle: CircleRegular,
    square: SquareRegular,
    triangle: TriangleRegular,

    // --- Back-compat: prefixed keys used by existing code paths ---
    waypoint: LocationRegular, emojismile: EmojiRegular, emojisad: EmojiRegular, emojifrown: EmojiRegular, emojineutral: EmojiRegular, textalignment: ListRegular, documentwithcontent: DocumentRegular,
    toolswrench: WrenchRegular, photospictures: ImageMultipleRegular, levelslayersitems: AppsRegular, items: ListRegular, enhance: LightbulbRegular, newspaper: DocumentRegular, support: QuestionCircleRegular,
    bug: BeakerRegular, printing3d: PrintRegular, shirt: PersonRegular, dockcheckproperties: ClipboardTaskRegular, checkboxchecked: CheckmarkRegular, opennewwindow: OpenRegular, chevronupcircle: ChevronUpRegular,
    leave: SignOutRegular, hospital: BuildingRegular, publictransport: VehicleSubwayRegular, transportation: VehicleCarRegular, phonehangup: PhoneRegular, alignleft: ListRegular, log: NotepadRegular, journal: NotepadRegular, note: NotepadRegular, medical: AddRegular,
    'icon.chevronleft': ChevronLeftRegular,
    'icon.chevronright': ChevronRightRegular,
    'icon.chevrondown': ChevronDownRegular,
    'icon.chevronup': ChevronUpRegular,
    'icon.cancel': DismissRegular,
    'icon.check': CheckmarkRegular,
    'icon.checkmark': CheckmarkRegular,
    'icon.download': ArrowDownloadRegular,
    'icon.edit': EditRegular,
    'icon.add': AddRegular,
    'icon.delete': DeleteRegular,
    'icon.save': SaveRegular,
    'icon.search': SearchRegular,
    'icon.person': PersonRegular,
};

/** The names the Creator Kit uses are those of the older Fluent icons. */
const OLDER: Record<string, string> = {
    accept: 'check', homesolid: 'home', collapsemenu: 'hamburger', globalnavbutton: 'hamburger', clear: 'cancel', chromeclose: 'cancel', blocked: 'cancelbadge', refresh: 'reload', settings: 'settings', gear: 'settings', contact: 'person', people: 'people', group: 'people', teamslogo: 'people',
    page: 'document', textdocument: 'document', pagelist: 'document', documentset: 'document', documentbulletlist: 'document', bulletedlist: 'items', bulletedlist2: 'items', list: 'items', gridviewmedium: 'items', tiles: 'items', info: 'information', infosolid: 'information', unknown: 'help', help: 'help', statuscirclequestionmark: 'help',
    calendar: 'calendarblank', event: 'calendarblank', searchdata: 'search', view: 'view', redeye: 'view', more: 'items', morevertical: 'items', forward: 'nextarrow', back: 'backarrow', navigateback: 'backarrow', share: 'share', mail: 'mail', chat: 'message', comment: 'message', website: 'globe', world: 'globe', globe: 'globe', link: 'link',
    warning: 'warning', completed: 'checkbadge', completedsolid: 'checkbadge', favoritestar: 'star', favoritestarfill: 'star', heart: 'heart', shop: 'shop', table: 'items', code: 'document', color: 'color', copyedit: 'copy', addtocalendar: 'calendarblank', paperclip: 'link', manufacture: 'settings', attach: 'link',
};
const iconOf = (name: unknown): React.FC<any> | undefined => { const n = String(name ?? '').toLowerCase().replace('icon.', ''); return ICON_MAP[n] ?? ICON_MAP[OLDER[n]]; };
/** An icon by name, for the controls that hold names in their Items. */
export const NamedIcon: React.FC<{ name: unknown; size?: number; color?: string }> = ({ name, size, color }) => { const Icon = iconOf(name) ?? StarRegular; return name ? <Icon style={{ fontSize: size, color, flex: '0 0 auto' }} aria-hidden /> : null; };

export const hasIcon = (name: unknown): boolean => { const n = String(name ?? '').toLowerCase().replace('icon.', ''); return !n || /^(data:|blob:|https?:)/.test(n) || Boolean(iconOf(n)); };

// Maps a Power Apps FontWeight enum string to a CSS weight.
export const fontWeightOf = (v: any): number => {
    const s = String(v || '').toLowerCase();
    if (s.includes('semibold')) return 600;
    if (s.includes('bold')) return 700;
    if (s.includes('lighter')) return 300;
    return 400;
};

// Resolves Align / VerticalAlign enum strings.
export const textAlignOf = (v: any): 'left' | 'center' | 'right' => {
    const s = String(v || '').toLowerCase();
    if (s.includes('center')) return 'center';
    if (s.includes('right')) return 'right';
    return 'left';
};
export const vAlignOf = (v: any): 'flex-start' | 'center' | 'flex-end' => {
    const s = String(v || '').toLowerCase();
    if (s.includes('top') || s.includes('start')) return 'flex-start';
    if (s.includes('bottom') || s.includes('end')) return 'flex-end';
    return 'center';
};

// Safely coerce any Power Fx value (incl. Date / record / table) to a display string.
// Prevents "Objects are not valid as a React child" crashes.
export const toDisplay = (v: any): string => {
    if (v == null) return '';
    if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
    if (typeof v === 'object') return '';
    return String(v);
};

/** DisplayMode arrives as Disabled or as DisplayMode.Disabled. */
export const isOff = (props: any) => /disabled|view/i.test(String(props.DisplayMode ?? ''));

/** View mode: it looks as usual and cannot be pressed. */
const isViewOnly = (props: any) => /view/i.test(String(props.DisplayMode ?? ''));

/** Drop down and combo box: one list of the rows in Items. */
const ChoiceRenderer: React.FC<{ props: any; combo?: boolean }> = ({ props, combo }) => {
    const textScale = useTextScale();
    const rows = choicesOf(props);
    const start = combo ? defaultChoices(props) : [defaultChoice(props)].filter(row => row != null);
    const startText = start.map(row => choiceText(row, props)).join('\n');
    const chosen: any[] = props._live?.SelectedItems ?? (props._live && 'Selected' in props._live ? [props._live.Selected].filter(row => row != null) : null);
    const [local, setLocal] = React.useState<any[] | null>(chosen ?? null);
    // Reset() or another Default puts the first choice back.
    const key = `${props._resets}\n${startText}`;
    const lastKey = React.useRef(key);
    React.useEffect(() => { if (lastKey.current !== key) { lastKey.current = key; setLocal(null); props._setLive?.(null); } /* eslint-disable-next-line */ }, [key]);
    const current = local ?? start;
    const texts = current.map(row => choiceText(row, props));
    const many = Boolean(combo && props.SelectMultiple !== false && props.SelectMultiple !== 'false');
    return (
        <div style={{ width: '100%', height: '100%' }} title={props.Tooltip}>
            <Dropdown
                placeholder={props.InputTextPlaceholder || props.HintText || (combo ? 'Find items' : '')}
                multiselect={many}
                disabled={isOff(props)}
                value={texts.join(', ')}
                selectedOptions={texts}
                onOptionSelect={(_e, data) => {
                    const next = rows.filter(row => data.selectedOptions.includes(choiceText(row, props)));
                    const last = next[next.length - 1] ?? null;
                    const live = combo ? { Selected: last, SelectedItems: next } : { Selected: last, SelectedText: { Value: choiceText(last, props) } };
                    setLocal(next);
                    props._setLive?.(live);
                    const formula = props.OnChange || props.OnSelect;
                    if (formula && props._onAction) props._onAction(formula, props._itemContext, { ...props, ...live });
                }}
                style={{ width: '100%', height: '100%', minWidth: 0 }}
                button={{
                    style: {
                        backgroundColor: props.Fill || 'white',
                        border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : '1px solid #ccc',
                        color: props.Color || 'black',
                        fontFamily: props.Font,
                        fontSize: props.Size ? `${Number(props.Size) * textScale}px` : undefined,
                        paddingLeft: props.PaddingLeft ? `${props.PaddingLeft}px` : undefined,
                    }
                }}
            >
                {rows.map((row, i) => <Option key={i} value={choiceText(row, props)}>{choiceText(row, props)}</Option>)}
            </Dropdown>
        </div>
    );
};

export const DropdownRenderer: React.FC<{ props: any }> = ({ props }) => <ChoiceRenderer props={props} />;

export const ComboboxRenderer: React.FC<{ props: any }> = ({ props }) => <ChoiceRenderer props={props} combo />;

export const LabelRenderer: React.FC<{ props: any }> = ({ props }) => {
    const textScale = useTextScale();
    const textAlign = textAlignOf(props.Align);
    const justifyContent = vAlignOf(props.VerticalAlign);
    // AutoHeight (or Wrap) lets text wrap; otherwise clamp to one clipped line.
    const wrap = props.AutoHeight === true || props.AutoHeight === 'true' || props.Wrap === true;
    const fontSize = (Number(props.Size) || 14) * textScale;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent,
                alignItems: textAlign === 'center' ? 'center' : (textAlign === 'right' ? 'flex-end' : 'flex-start'),
                height: '100%',
                width: '100%',
                overflow: 'hidden',
                backgroundColor: props.Fill || 'transparent',
                paddingTop: props.PaddingTop ? `${props.PaddingTop}px` : undefined,
                paddingRight: props.PaddingRight ? `${props.PaddingRight}px` : undefined,
                paddingBottom: props.PaddingBottom ? `${props.PaddingBottom}px` : undefined,
                paddingLeft: props.PaddingLeft ? `${props.PaddingLeft}px` : undefined,
                border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : undefined,
                borderRadius: props.BorderRadius ? `${props.BorderRadius}px` : undefined,
                cursor: props.OnSelect ? 'pointer' : 'default',
                boxSizing: 'border-box',
            }}
            onClick={props.OnSelect ? () => { if (props._onAction) props._onAction(props.OnSelect, props._itemContext, props); } : undefined}
        >
            <span
                style={{
                    color: props.FontColor || props.Color || '#323338',
                    textAlign: textAlign as any,
                    fontSize: `${fontSize}px`,
                    fontWeight: fontWeightOf(props.FontWeight || props.Weight),
                    fontFamily: props.Font || undefined,
                    lineHeight: 1.25,
                    // Text taller than its box runs over the padding before it is cut off.
                    flexShrink: 0,
                    whiteSpace: wrap ? 'normal' : 'nowrap',
                    overflow: 'hidden',
                    textOverflow: wrap ? 'clip' : 'ellipsis',
                    width: '100%',
                }}
            >
                {toDisplay(props.Text)}
            </span>
        </div>
    );
};

export const ButtonRenderer: React.FC<{ props: any }> = ({ props }) => {
    const textScale = useTextScale();
    const [isHovered, setIsHovered] = React.useState(false);
    const [isPressed, setIsPressed] = React.useState(false);

    // Determine effective colors
    let effectiveFill = props.Fill;
    if (isPressed && props.PressedFill) effectiveFill = props.PressedFill;
    else if (isHovered && props.HoverFill) effectiveFill = props.HoverFill;

    // Handle transparent fill explicitly for FluentButton appearance
    if (effectiveFill === 'RGBA(0, 0, 0, 0)') effectiveFill = 'transparent';

    let effectiveBorderColor = props.BorderColor;
    if (isPressed && props.PressedBorderColor) effectiveBorderColor = props.PressedBorderColor;
    else if (isHovered && props.HoverBorderColor) effectiveBorderColor = props.HoverBorderColor;

    let effectiveColor = props.Color;
    if (isPressed && props.PressedColor) effectiveColor = props.PressedColor;
    else if (isHovered && props.HoverColor) effectiveColor = props.HoverColor;


    const iconName = typeof props.Icon === 'string' ? props.Icon.toLowerCase() : '';
    const IconComponent = iconName ? (iconOf(iconName) || StarRegular) : null;

    const fontSize = (Number(props.FontSize ?? props.Size) || 14) * textScale;
    const fontWeight = fontWeightOf(props.Weight || props.FontWeight);

    // Appearance mapping
    const appStr = String(props.Appearance || '').toLowerCase();
    const appearance = appStr.includes('subtle') ? 'subtle' :
        (appStr.includes('outline') ? 'outline' :
            (appStr.includes('transparent') ? 'transparent' :
                (appStr.includes('secondary') ? 'secondary' :
                    (appStr.includes('primary') ? 'primary' :
                        (effectiveFill === 'transparent' || effectiveFill === undefined ? 'transparent' : 'primary')))));

    // Power Apps greys a disabled button out. One in view mode keeps its own colours and only does nothing.
    const isDisabled = isOff(props);
    const isGrey = isDisabled && !isViewOnly(props);
    const room = (value: any) => (value != null && Number.isFinite(Number(value)) ? `${Number(value)}px` : undefined);

    return (
        <FluentButton
            aria-label={typeof props.AccessibleLabel === 'string' && props.AccessibleLabel ? props.AccessibleLabel : undefined}
            appearance={appearance as any}
            disabled={isGrey}
            aria-disabled={isDisabled || undefined}
            tabIndex={isDisabled ? -1 : undefined}
            onMouseEnter={() => !isDisabled && setIsHovered(true)}
            onMouseLeave={() => { setIsHovered(false); setIsPressed(false); }}
            onMouseDown={() => !isDisabled && setIsPressed(true)}
            onMouseUp={() => setIsPressed(false)}
            icon={IconComponent ? <IconComponent /> : undefined}
            onClick={() => {
                if (props.OnSelect && props._onAction && !isDisabled) {
                    props._onAction(props.OnSelect, props._itemContext, props);
                }
            }}
            style={{
                width: '100%',
                height: '100%',
                backgroundColor: !isGrey ? (effectiveFill !== 'transparent' ? effectiveFill : undefined) : props.DisabledFill,
                color: !isGrey ? (effectiveColor || undefined) : props.DisabledColor,
                border: (props.BorderThickness > 0 && effectiveBorderColor) ? `${props.BorderThickness}px solid ${isGrey ? props.DisabledBorderColor || effectiveBorderColor : effectiveBorderColor}` : 'none',
                fontSize: `${fontSize}px`,
                minWidth: 0, // Fluent keeps a button at 96px or more, and a narrower one was cut off
                fontWeight: fontWeight as any,
                fontFamily: props.Font,
                borderTopLeftRadius: props.RadiusTopLeft ? `${props.RadiusTopLeft}px` : (props.BorderRadius ? `${props.BorderRadius}px` : undefined),
                borderTopRightRadius: props.RadiusTopRight ? `${props.RadiusTopRight}px` : (props.BorderRadius ? `${props.BorderRadius}px` : undefined),
                borderBottomLeftRadius: props.RadiusBottomLeft ? `${props.RadiusBottomLeft}px` : (props.BorderRadius ? `${props.BorderRadius}px` : undefined),
                borderBottomRightRadius: props.RadiusBottomRight ? `${props.RadiusBottomRight}px` : (props.BorderRadius ? `${props.BorderRadius}px` : undefined),
                display: 'flex',
                alignItems: String(props.VerticalAlign ?? '').toLowerCase().includes('bottom') ? 'flex-end' : (String(props.VerticalAlign ?? '').toLowerCase().includes('top') ? 'flex-start' : 'center'),
                justifyContent: String(props.Align ?? '').toLowerCase().includes('right') ? 'flex-end' : (String(props.Align ?? '').toLowerCase().includes('left') ? 'flex-start' : 'center'),
                paddingTop: room(props.PaddingTop),
                paddingRight: room(props.PaddingRight),
                paddingBottom: room(props.PaddingBottom),
                paddingLeft: room(props.PaddingLeft),
                lineHeight: 1.25,
                cursor: isDisabled ? 'default' : undefined,
            }}
        >
            {props.Text == null ? (props._Packaged ? '' : 'Button') : toDisplay(props.Text)}
        </FluentButton>
    );
};

// ... (previous imports)

// ... (LabelRenderer, ButtonRenderer)

export const TextInputRenderer: React.FC<{ props: any }> = ({ props }) => {
    const textScale = useTextScale();
    const initial = props.Value != null ? String(props.Value) : (props.Default != null ? String(props.Default) : '');
    // What was typed stays while another screen is open, until Default changes.
    const [value, setValue] = React.useState(props._live?._from === initial ? String(props._live.Text) : initial);
    const key = `${props._resets}\n${initial}`;
    const lastKey = React.useRef(key);
    React.useEffect(() => { if (lastKey.current !== key) { lastKey.current = key; setValue(initial); props._setLive?.(null); } /* eslint-disable-next-line */ }, [key]);
    const shared = {
        value,
        placeholder: props.Placeholder || props.HintText || '',
        disabled: isOff(props),
        'aria-label': typeof props.AccessibleLabel === 'string' ? props.AccessibleLabel : undefined,
        onChange: (_e: any, data: { value: string }) => {
            setValue(data.value);
            const acts = Boolean(props.OnChange && props._onAction);
            props._setLive?.({ Text: data.value, _from: initial }, acts); // the formula draws the screen again
            if (acts) props._onAction(props.OnChange, props._itemContext, { ...props, Text: data.value });
        },
        style: {
            width: '100%',
            height: '100%',
            backgroundColor: props.Fill || '#fff',
            color: props.Color,
            fontFamily: props.Font,
            fontSize: `${(Number(props.Size) || 14) * textScale}px`,
            // Room that the app keeps free, mostly for an icon it puts on top. The usual 12 is already there.
            paddingLeft: Number(props.PaddingLeft) > 12 ? Number(props.PaddingLeft) - 2 : undefined,
            paddingRight: Number(props.PaddingRight) > 12 ? Number(props.PaddingRight) - 2 : undefined,
        },
    };

    return (
        <div style={{ width: '100%', height: '100%' }} title={props.Tooltip}>
            {/multiline/i.test(String(props.Mode ?? ''))
                ? <Textarea {...shared} resize="none" textarea={{ style: { height: '100%', maxHeight: 'none', fontSize: 'inherit' } }} />
                : <Input {...shared} appearance="outline" type={/password/i.test(String(props.Mode ?? '')) ? 'password' : 'text'} />}
        </div>
    );
};

export const RectangleRenderer: React.FC<{ props: any }> = ({ props }) => (
    <div
        onClick={() => {
            if (props.OnSelect && props._onAction) {
                props._onAction(props.OnSelect, props._itemContext, props);
            }
        }}
        style={{
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            backgroundColor: props.Fill || 'transparent',
            border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : 'none',
            borderRadius: props.RadiusTopLeft ? `${props.RadiusTopLeft}px` : undefined,
            boxShadow: props.DropShadow,
            cursor: props.OnSelect ? 'pointer' : 'default'
        }} />
);

export const GroupContainerRenderer: React.FC<{ props: any; children?: React.ReactNode }> = ({ props, children }) => {
    // Debug logging
    if (props.Variant === 'AutoLayout') {
        // console.log('GroupContainer AutoLayout:', props.ControlName, props.Variant);
    }
    return (
        <div style={{
            width: '100%',
            height: '100%',
            backgroundColor: props.Fill || 'transparent',
            // Support border properties
            border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : 'none',

            // Support Radius (Assuming uniform or leveraging individual if needed, mimicking Rectangle)
            borderTopLeftRadius: props.RadiusTopLeft ? `${props.RadiusTopLeft}px` : undefined,
            borderTopRightRadius: props.RadiusTopRight ? `${props.RadiusTopRight}px` : undefined,
            borderBottomLeftRadius: props.RadiusBottomLeft ? `${props.RadiusBottomLeft}px` : undefined,
            borderBottomRightRadius: props.RadiusBottomRight ? `${props.RadiusBottomRight}px` : undefined,

            // Layout properties
            boxShadow: props.DropShadow,
            overflowY: /scroll/i.test(`${props.LayoutOverflowY ?? ''} ${props.LayoutOverflowX ?? ''}`) ? 'auto' : (/hid/i.test(String(props.LayoutOverflowY ?? '')) ? 'hidden' : 'visible'),

            // Flex properties for children
            display: props.Variant === 'AutoLayout' ? 'flex' : 'block',
            flexDirection: (String(props.LayoutDirection ?? '').toLowerCase().includes('vertical') ? 'column' : 'row') as any,
            alignItems: (String(props.LayoutAlignItems ?? '').toLowerCase().includes('center') ? 'center' :
                (String(props.LayoutAlignItems ?? '').toLowerCase().includes('stretch') ? 'stretch' :
                    (String(props.LayoutAlignItems ?? '').toLowerCase().includes('start') ? 'flex-start' :
                        (String(props.LayoutAlignItems ?? '').toLowerCase().includes('end') ? 'flex-end' : undefined)))) as any,
            justifyContent: (String(props.LayoutJustifyContent ?? '').toLowerCase().includes('center') ? 'center' :
                (String(props.LayoutJustifyContent ?? '').toLowerCase().includes('start') ? 'flex-start' :
                    (String(props.LayoutJustifyContent ?? '').toLowerCase().includes('end') ? 'flex-end' :
                        (String(props.LayoutJustifyContent ?? '').toLowerCase().includes('spacebetween') ? 'space-between' : undefined)))) as any,
            boxSizing: 'border-box',
            gap: props.LayoutGap ? (typeof props.LayoutGap === 'number' ? `${props.LayoutGap}px` : props.LayoutGap) : undefined,

            paddingTop: props.PaddingTop ? `${props.PaddingTop}px` : undefined,
            paddingRight: props.PaddingRight ? `${props.PaddingRight}px` : undefined,
            paddingBottom: props.PaddingBottom ? `${props.PaddingBottom}px` : undefined,
            paddingLeft: props.PaddingLeft ? `${props.PaddingLeft}px` : undefined,
            flexWrap: props.LayoutWrap ? 'wrap' : 'nowrap',
            overflow: /scroll/i.test(`${props.LayoutOverflowY ?? ''} ${props.LayoutOverflowX ?? ''}`) ? 'auto' : 'hidden', // Default to hidden for containers
        }}>
            {children}
        </div>
    );
};

export const ScreenRenderer: React.FC<{ props: any; children?: React.ReactNode }> = ({ props, children }) => (
    <div style={{
        width: '100%',
        height: '100%',
        backgroundColor: props.Fill || 'white',
        backgroundImage: props.BackgroundImage ? `url("${String(props.BackgroundImage).replace(/["\\]/g, encodeURIComponent)}")` : undefined,
        backgroundSize: /fill$/i.test(String(props.ImagePosition ?? '')) ? 'cover' : /fit$/i.test(String(props.ImagePosition ?? '')) ? 'contain' : /stretch/i.test(String(props.ImagePosition ?? '')) ? '100% 100%' : 'auto',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'center',
        overflow: 'hidden',
    }}
        onClick={() => {
            if (props.OnSelect && props._onAction) {
                props._onAction(props.OnSelect, props._itemContext, props);
            }
        }}
    >
        {children}
    </div>
);

export const CircleRenderer: React.FC<{ props: any }> = ({ props }) => (
    <div style={{
        width: '100%',
        height: '100%',
        backgroundColor: props.Fill || 'transparent',
        border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : 'none',
        borderRadius: '50%'
    }} />
);

// ... (IconRenderer, ImageRenderer)

const dayText = (v: any) => {
    const d = v instanceof Date ? v : v ? new Date(v) : null;
    return d && !isNaN(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
};

export const DatePickerRenderer: React.FC<{ props: any }> = ({ props }) => {
    const isDisabled = isOff(props);
    const initial = dayText(props.SelectedDate ?? props.DefaultDate);
    const [day, setDay] = React.useState(props._live?._from === initial ? dayText(props._live.SelectedDate) : initial);
    const key = `${props._resets}\n${initial}`;
    const lastKey = React.useRef(key);
    React.useEffect(() => { if (lastKey.current !== key) { lastKey.current = key; setDay(initial); props._setLive?.(null); } /* eslint-disable-next-line */ }, [key]);
    return (
        <input
            type="date"
            aria-label={props.AccessibleLabel}
            disabled={isDisabled}
            value={day}
            onChange={e => {
                const text = e.target.value;
                const [y, m, d] = text.split('-').map(Number);
                const date = text ? new Date(y, m - 1, d) : null;
                setDay(text);
                props._setLive?.({ SelectedDate: date, _from: initial });
                if (props.OnChange && props._onAction) props._onAction(props.OnChange, props._itemContext, { ...props, SelectedDate: date });
            }}
            style={{
                width: '100%',
                height: '100%',
                padding: '0 8px',
                boxSizing: 'border-box',
                backgroundColor: isDisabled ? props.DisabledFill || props.Fill || '#f3f2f1' : props.Fill || '#fff',
                border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${isDisabled ? props.DisabledBorderColor || props.BorderColor : props.BorderColor}` : 'none',
                color: isDisabled ? props.DisabledColor || props.Color || '#a19f9d' : props.Color || '#000',
                fontFamily: props.Font,
                opacity: isDisabled ? 0.8 : 1,
            }}
        />
    );
};

// --- New Renderers ---



export const IconRenderer: React.FC<{ props: any }> = ({ props }) => {
    const iconName = String(props.Icon || '').toLowerCase();
    const IconComponent = iconOf(iconName) || StarRegular; // Default to star if unknown

    return (
        <div
            onClick={() => {
                if (props.OnSelect && props._onAction) props._onAction(props.OnSelect, props._itemContext, props);
            }}
            title={props.Tooltip}
            style={{
                color: props.IconColor || props.Color || 'inherit',
                backgroundColor: props.Fill || undefined,
                boxSizing: 'border-box',
                padding: [props.PaddingTop, props.PaddingRight, props.PaddingBottom, props.PaddingLeft].map(v => `${Number(v) || 0}px`).join(' '),
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: props.Rotation ? `rotate(${props.Rotation}deg)` : undefined,
                cursor: props.OnSelect ? 'pointer' : 'default'
            }}>
            <IconComponent style={{ fontSize: Number(props.Height) || 20, width: '100%', height: '100%' }} />
        </div>
    );
};

export const ToggleRenderer: React.FC<{ props: any }> = ({ props }) => {
    const [checked, setChecked] = React.useState(Boolean(props.Checked ?? props.Default));
    React.useEffect(() => { setChecked(Boolean(props.Checked ?? props.Default)); }, [props.Checked, props.Default, props._resets]);
    const onColor = props.TrueFill || 'rgba(0, 115, 234, 1)';
    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center' }}>
            <div
                role="switch" aria-checked={checked} aria-label={typeof props.AccessibleLabel === 'string' ? props.AccessibleLabel : undefined}
                onClick={() => {
                    if (isOff(props)) return;
                    const next = !checked;
                    setChecked(next);
                    props._setLive?.({ Value: next }, true);
                    const action = next ? props.OnCheck : props.OnUncheck;
                    const formulas = [action, props.OnChange, props.OnSelect].filter(Boolean);
                    if (formulas.length && props._onAction) formulas.forEach(f => props._onAction(f, props._itemContext, { ...props, Value: next }));
                    else props._setLive?.({ Value: next });
                }}
                style={{
                    width: 40, height: 20, borderRadius: 10, position: 'relative', cursor: 'pointer',
                    backgroundColor: checked ? onColor : 'rgba(0,0,0,0.25)', transition: 'background-color 0.15s',
                }}
            >
                <div style={{
                    width: 16, height: 16, borderRadius: '50%', background: '#fff', position: 'absolute',
                    top: 2, left: checked ? 22 : 2, transition: 'left 0.15s', boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                }} />
            </div>
        </div>
    );
};



export const ImageRenderer: React.FC<{
    props: any;
    appId?: string | null;
    appImages?: any[];
    onUploadSuccess?: (img: any) => void
}> = ({ props, appId, appImages, onUploadSuccess }) => {
    const [hasError, setHasError] = React.useState(false);
    const [isHovered, setIsHovered] = React.useState(false);
    const [isPressed, setIsPressed] = React.useState(false);
    let src = props.Image;
    const imageName = typeof src === 'string' ? src : props.ControlName;

    // Resolve named images from appImages
    if (typeof src === 'string' && appImages) {
        const syncedImage = appImages.find(img => img.name === src);
        if (syncedImage) {
            src = syncedImage.url;
        }
    }

    // Simple cleanup for the complex formula string provided by user
    if (typeof src === 'string' && src.includes('data:image') && !src.trimStart().startsWith('data:')) {
        // If it starts with data: but has trailing quotes or junk from a raw formula pick, clean it.
        // However, we should be careful NOT to truncate if it's a valid complex URI.
        const start = src.indexOf('data:image');
        if (start !== -1) {
            let possibleSrc = src.substring(start);
            // If it ends with a quote that was part of a larger formula string
            if (possibleSrc.includes('"')) {
                const end = possibleSrc.indexOf('"');
                src = possibleSrc.substring(0, end);
            } else {
                src = possibleSrc;
            }
        }
    }

    // If no source and we have appId, show upload dropbox
    // But ONLY if it's not a formula result (like raw SVG content)
    const isSvgContent = typeof src === 'string' && src.trim().startsWith('<svg');
    const isFormula = typeof src === 'string' && (src.includes('&') || src.includes('(')) && !/^\s*(https?|blob|data):/i.test(src);
    const isDataUri = typeof src === 'string' && src.trimStart().startsWith('data:');
    // Nothing to show is an empty box, as in Power Apps, not a broken picture.
    React.useEffect(() => { setHasError(false); }, [src]);
    const empty = src == null || src === '';

    if ((!src || src === imageName) && !isSvgContent && appId) {
        return (
            <ImageUpload
                appId={appId}
                controlName={props.ControlName}
                imageName={imageName}
                onUploadSuccess={(url) => {
                    if (onUploadSuccess) onUploadSuccess({ name: imageName, url });
                }}
            />
        );
    }

    if (isSvgContent) {
        return (
            <div
                onClick={() => {
                    if (props.OnSelect && props._onAction) props._onAction(props.OnSelect, props._itemContext, props);
                }}
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: props.Fill || 'transparent',
                    paddingTop: props.PaddingTop ? `${props.PaddingTop}px` : undefined,
                    paddingRight: props.PaddingRight ? `${props.PaddingRight}px` : undefined,
                    paddingBottom: props.PaddingBottom ? `${props.PaddingBottom}px` : undefined,
                    paddingLeft: props.PaddingLeft ? `${props.PaddingLeft}px` : undefined,
                    border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : undefined,
                    cursor: props.OnSelect ? 'pointer' : 'default',
                    overflow: 'hidden'
                }}
                dangerouslySetInnerHTML={{ __html: safeHtml(src) }}
            />
        );
    }

    if (isFormula && !isDataUri) {
        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f0f0', border: '1px solid #ccc' }}>
                <ImageRegular style={{ fontSize: 24, color: '#999' }} />
            </div>
        );
    }

    if (hasError || empty) {
        if (empty) return <div style={{ width: '100%', height: '100%', backgroundColor: props.Fill || 'transparent', cursor: props.OnSelect ? 'pointer' : 'default' }} onClick={() => { if (props.OnSelect && props._onAction) props._onAction(props.OnSelect, props._itemContext, props); }} />;
        return (
            <div style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,0,0,0.05)',
                border: '1px solid rgba(255,0,0,0.2)',
                fontSize: '10px',
                color: '#d13438'
            }}>
                [Image Error]
            </div>
        );
    }

    const isDisabled = isOff(props);

    let effectiveFill = props.Fill || 'transparent';
    if (isDisabled) effectiveFill = props.DisabledFill || effectiveFill;
    else if (isPressed && props.PressedFill) effectiveFill = props.PressedFill;
    else if (isHovered && props.HoverFill) effectiveFill = props.HoverFill;

    return (
        <img
            src={src}
            alt={imageName || "Control"}
            onMouseEnter={() => !isDisabled && setIsHovered(true)}
            onMouseLeave={() => { setIsHovered(false); setIsPressed(false); }}
            onMouseDown={() => !isDisabled && setIsPressed(true)}
            onMouseUp={() => setIsPressed(false)}
            onClick={() => {
                if (props.OnSelect && props._onAction && !isDisabled) props._onAction(props.OnSelect, props._itemContext, props);
            }}
            style={{
                width: '100%',
                height: '100%',
                objectFit: /fill$/i.test(String(props.ImagePosition ?? '')) ? 'cover' : /stretch/i.test(String(props.ImagePosition ?? '')) ? 'fill' : /center/i.test(String(props.ImagePosition ?? '')) ? 'none' : 'contain',
                transform: props.ImageRotation && /rotate(\d+)/i.test(String(props.ImageRotation)) ? `rotate(${/rotate(\d+)/i.exec(String(props.ImageRotation))![1]}deg)` : undefined,
                backgroundColor: effectiveFill,
                paddingTop: props.PaddingTop ? `${props.PaddingTop}px` : undefined,
                paddingRight: props.PaddingRight ? `${props.PaddingRight}px` : undefined,
                paddingBottom: props.PaddingBottom ? `${props.PaddingBottom}px` : undefined,
                paddingLeft: props.PaddingLeft ? `${props.PaddingLeft}px` : undefined,
                borderTopLeftRadius: props.RadiusTopLeft ? `${props.RadiusTopLeft}px` : undefined,
                borderTopRightRadius: props.RadiusTopRight ? `${props.RadiusTopRight}px` : undefined,
                borderBottomLeftRadius: props.RadiusBottomLeft ? `${props.RadiusBottomLeft}px` : undefined,
                borderBottomRightRadius: props.RadiusBottomRight ? `${props.RadiusBottomRight}px` : undefined,
                border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : undefined,
                cursor: props.OnSelect && !isDisabled ? 'pointer' : 'default',
                opacity: isDisabled ? 0.7 : 1
            }}
            onError={() => {
                setHasError(true);
            }}
        />
    );
};



/** A form: its cards follow each other in rows, as many side by side as fit. */
export const FormRenderer: React.FC<{ props: any; children?: React.ReactNode }> = ({ props, children }) => (
    <div style={{
        width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'auto',
        display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start',
        backgroundColor: props.Fill || 'transparent',
        border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : 'none',
    }}>
        {children}
    </div>
);

export const TypedDataCardRenderer: React.FC<{ props: any; children?: React.ReactNode }> = ({ props, children }) => (
    <div style={{
        width: '100%', height: '100%', boxSizing: 'border-box', position: 'relative',
        backgroundColor: props.Fill || 'transparent',
        border: (props.BorderThickness > 0 && props.BorderColor) ? `${props.BorderThickness}px solid ${props.BorderColor}` : undefined,
    }}>
        {!React.Children.count(children) && <strong style={{ fontSize: 10, color: '#666' }}>{toDisplay(props.DisplayName || props.DataField)}</strong>}
        {children}
    </div>
);
