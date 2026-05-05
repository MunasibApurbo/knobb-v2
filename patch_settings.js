const fs = require('fs');
const file = './src/contexts/SettingsContext.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Add textScale to SettingsState
content = content.replace(/showLockScreenArtwork: boolean;/, 'showLockScreenArtwork: boolean;\n    textScale: number;');

// 2. Add setTextScale to SettingsContextType
content = content.replace(/setShowLockScreenArtwork: \(enabled: boolean\) => void;/, 'setShowLockScreenArtwork: (enabled: boolean) => void;\n    setTextScale: (scale: number) => void;');

// 3. Add textScale to SyncedUiPreferences
content = content.replace(/\| "showLockScreenArtwork"/, '| "showLockScreenArtwork"\n    | "textScale"');

// 4. Update VALID_FONTS
content = content.replace(/const VALID_FONTS: Font\[\] = \[.*?\];/, 'const VALID_FONTS: Font[] = ["System Default", "Inter", "Roboto", "Outfit", "JetBrains Mono", "Poppins", "Nunito", "Space Grotesk", "Manrope", "Plus Jakarta Sans", "DM Sans", "Work Sans", "Fira Sans"];');

// 5. Update type Font
content = content.replace(/type Font = "System Default" \| "Inter" \| "Roboto" \| "Outfit" \| "JetBrains Mono" \| "Poppins" \| "Nunito" \| "Space Grotesk";/, 'type Font = "System Default" | "Inter" | "Roboto" | "Outfit" | "JetBrains Mono" | "Poppins" | "Nunito" | "Space Grotesk" | "Manrope" | "Plus Jakarta Sans" | "DM Sans" | "Work Sans" | "Fira Sans";');

// 6. Add parseSyncedUiPreferences parsing
content = content.replace(/const blurEffects = readBooleanValue\(value\.blurEffects\);/, 'const blurEffects = readBooleanValue(value.blurEffects);\n    const textScale = readNumberValue(value.textScale);');
content = content.replace(/\.\.\.\(blurEffects \!\=\= undefined \? \{ blurEffects \} \: \{\}\),/, '...(blurEffects !== undefined ? { blurEffects } : {}),\n        ...(textScale !== undefined ? { textScale } : {}),');

// 7. Add useState inside SettingsProvider
content = content.replace(/const \[showLockScreenArtwork, setShowLockScreenArtworkState\] = useState\(\(\) => safeStorageGetItem\("show-lockscreen-artwork"\) \!\=\= "false"\);/, 'const [showLockScreenArtwork, setShowLockScreenArtworkState] = useState(() => safeStorageGetItem("show-lockscreen-artwork") !== "false");\n    const [textScale, setTextScaleState] = useState(() => Number(safeStorageGetItem("text-scale") || "1"));');

// 8. Apply document element variable and safe storage
content = content.replace(/const setTextScale = useCallback\(\(scale: number\) => \{\n.*?\}, \[\]\);/s, ''); // clean if exists
content = content.replace(/const setShowLockScreenArtwork = useCallback\(\(enabled: boolean\) => \{.*?\n    \}, \[\]\);/s, '$&\n\n    const setTextScale = useCallback((scale: number) => {\n        setTextScaleState(scale);\n        safeStorageSetItem("text-scale", String(scale));\n    }, []);\n\n    useEffect(() => {\n        document.documentElement.style.setProperty("--app-text-scale", String(textScale));\n    }, [textScale]);');

// 9. Add to applySyncedUiPreferences
content = content.replace(/if \(preferences\.showLockScreenArtwork \!\=\= undefined\) \{.*?\}/s, '$&\n        if (preferences.textScale !== undefined) {\n            setTextScaleState(preferences.textScale);\n            safeStorageSetItem("text-scale", String(preferences.textScale));\n        }');

// 10. Add to useMemo return
content = content.replace(/showLockScreenArtwork, setShowLockScreenArtwork,/s, '$&\n        textScale, setTextScale,');

// 11. Add to useMemo dependencies
content = content.replace(/showLockScreenArtwork/g, 'showLockScreenArtwork, textScale');
content = content.replace(/setShowLockScreenArtwork/g, 'setShowLockScreenArtwork, setTextScale');

// 12. Fix SyncedUiPreferences return in useMemo
content = content.replace(/blurEffects,\n        downloadFormat,/s, 'blurEffects,\n        downloadFormat,\n        textScale,');

fs.writeFileSync(file, content);
console.log("SettingsContext.tsx updated!");
