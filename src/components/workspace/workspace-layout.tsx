import { Content } from '@/components/workspace/content';
import { Sidebar } from '@/components/workspace/sidebar';
import { TransportBar } from '@/components/workspace/transport-bar';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { useSettings } from '@/lib/settings/settings-context';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@pziel/pureui';
import { useCallback } from 'react';
import type { GroupImperativeHandle } from 'react-resizable-panels';

export function WorkspaceLayout() {
  const { isSidebarVisible, isContentVisible, isTransportVisible, registerPanelGroup } =
    useWorkspace();
  const workspaceGroupRef = useCallback(
    (handle: GroupImperativeHandle | null) => registerPanelGroup('workspace', handle),
    [registerPanelGroup],
  );
  const { settings, saveLayout } = useSettings();

  // The normal resizable tree stays MOUNTED even when content is hidden - it is
  // only display:none'd (the `hidden` attr) so the <video> inside Content keeps
  // playing (unmounting it restarts from 0; same rule as the sidebar-toggle
  // stable-tree learning). When content is hidden the shell collapses to the
  // mini stack below: the sidebar (if visible) reflows into a "top bar" above
  // the transport bar, and the transport bar docks at the bottom.
  return (
    <div className="flex h-full w-full flex-col">
      <div hidden={!isContentVisible} className="min-h-0 flex-1">
        <ResizablePanelGroup
          orientation="horizontal"
          className="h-full w-full"
          groupRef={workspaceGroupRef}
          defaultLayout={settings.layout}
          onLayoutChanged={saveLayout}
        >
          {isSidebarVisible && (
            <ResizablePanel
              key="sidebar"
              id="sidebar"
              defaultSize="20%"
              minSize="12%"
              maxSize="40%"
            >
              <Sidebar />
            </ResizablePanel>
          )}
          {isSidebarVisible && (
            <ResizableHandle
              key="handle"
              // The window is transparent (the mpv surface shows through the
              // webview), so the handle's translucent `bg-border` line composites
              // over the DESKTOP and reads as a bright 1px stripe of wallpaper
              // between the sidebar and the viewport. Paint the app background
              // under it: the background extends below the border box, so the
              // line keeps its border colour but is now opaque.
              className="border-l border-border bg-background"
            />
          )}
          <ResizablePanel key="content" id="content" defaultSize="80%">
            <Content />
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      {!isContentVisible && isSidebarVisible && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-b border-border">
          <Sidebar />
        </div>
      )}
      {!isContentVisible && isTransportVisible && <TransportBar />}
    </div>
  );
}
