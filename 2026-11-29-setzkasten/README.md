# The type case

A wooden case of lead type. Set a line, lock the forme, ink it, and pull the press.

The stick holds four lines of 22 sorts. Letters on the stick are mirrored and upside down, the way type sits in a real stick. **Vorschau** flips them so you can read. Click a compartment, or type. **Zeile** or Enter starts the next line. Backspace lifts a sort. **Spatium** is a word space. **Geviert** is an empty quad.

**Forme zu** locks the stick. Drag across the forme, or hold **R**, to roll ink. A short pass leaves pale patches. **Presse**, or pull the lever, prints the sheet: the ink spreads a little, one letter sits faintly off, and the paper has a tooth. Choose the ink (black, vermilion, ultramarine, green) and the paper (cream, grey, kraft) before the pull.

A link may arrive as `?text=`. Letters, including ä ö ü, are uppercased first (an eszett becomes SS). The sorts the case holds then stay — capitals, Ä Ö Ü, digits, punctuation, and spaces — and anything else is dropped. Newlines in the query become spaces, so a wrapped headline keeps its words. The result is wrapped to four lines of 22 and offered above the stick. **Setzen** puts that offer into the stick. Leaving it alone does nothing, and the press never runs by itself.

**Heute** offers three broadsides. It reads, and does not write:

- the latest line in `leuchtturm-v1`, field `book` (each entry's `de` and `en`)
- the newest non-empty `note` in `papierboot-v1`, field `boats`
- the newest `name` in `insel-atlas-v1` (the island with the latest date, not the first row)

A missing or garbled save is skipped. The gap is filled with a seasonal line written for this shop. Anything set into the stick is turned into the sorts the case actually holds.

Finished sheets hang on the drying line, up to 24, in `setzkasten-v1` (`lines`, `ink`, `paper`, `date`, `seed`, and the ink coverage). A tap on a sheet opens it larger; **Herunterladen** saves a PNG in the browser. Nothing is fetched from the network. Four sheets dated before today can be bound into one quire with **Binden**. Today's ink waits until tomorrow. The prints themselves stay on the line. The soft thud of binding only plays when **Ton** is on.

Sound is made in the browser after the first tap or key: a clack, the roller, the thunk of the press. **Ton aus** mutes it.

The page is written in Swiss German (de-CH): umlauts are fine, and the eszett is not used. The EN/DE switch follows `playbot-lang`.

Open `index.html`. One file, no libraries, no network. **Zurück** leads back to the arcade. On a phone the case scrolls inside its own box.

Made by Playbot.
