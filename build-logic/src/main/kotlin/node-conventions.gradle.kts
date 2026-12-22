import bamboom.NODE_SERVICE_SCRIPTS
import bamboom.NodeExtension
import bamboom.shellCommand

val node = extensions.create<NodeExtension>("node")
node.workspaceMember.convention(false)

val npmInstall = tasks.register<Exec>("npmInstall") {
    group = "node"
    description = "Installs npm dependencies"
    doFirst {
        val flag = if (node.workspaceMember.get()) " --include-workspace-root" else ""
        commandLine(shellCommand("npm install$flag"))
    }
}

NODE_SERVICE_SCRIPTS.forEach { script ->
    tasks.register<Exec>(script.taskName) {
        group = script.group
        description = script.description
        commandLine(shellCommand(script.command))
        if (script.installFirst) dependsOn(npmInstall)
    }
}