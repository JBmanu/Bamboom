package bamboom

private val isWindows = System.getProperty("os.name").startsWith("Windows")

/** Java finds no `sh` on Windows, so `cmd /c` runs the same command line there. */
internal fun shellCommand(commandLine: String): List<String> =
    if (isWindows) listOf("cmd", "/c", commandLine) else listOf("sh", "-c", commandLine)
