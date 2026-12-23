"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";

const modalHistoryStack: string[] = [];
const modalPopstateHandlers = new Map<string, () => void>();
let pendingProgrammaticBacks = 0;
let isPopstateListenerAttached = false;

function removeDialogFromStack(dialogId: string) {
  const index = modalHistoryStack.lastIndexOf(dialogId);
  if (index !== -1) {
    modalHistoryStack.splice(index, 1);
  }
}

function detachPopstateListenerIfIdle() {
  if (
    typeof window !== "undefined" &&
    isPopstateListenerAttached &&
    pendingProgrammaticBacks === 0 &&
    modalPopstateHandlers.size === 0
  ) {
    window.removeEventListener("popstate", handleModalPopstate);
    isPopstateListenerAttached = false;
  }
}

function handleModalPopstate() {
  if (pendingProgrammaticBacks > 0) {
    pendingProgrammaticBacks -= 1;
    detachPopstateListenerIfIdle();
    return;
  }

  const topDialogId = modalHistoryStack[modalHistoryStack.length - 1];
  if (!topDialogId) {
    detachPopstateListenerIfIdle();
    return;
  }

  modalPopstateHandlers.get(topDialogId)?.();
}

function ensurePopstateListener() {
  if (typeof window === "undefined" || isPopstateListenerAttached) {
    return;
  }
  window.addEventListener("popstate", handleModalPopstate);
  isPopstateListenerAttached = true;
}

function createPopstateChangeEventDetails(): DialogPrimitive.Root.ChangeEventDetails {
  return {
    reason: "none",
    event: new Event("popstate"),
    cancel: () => {},
    allowPropagation: () => {},
    isCanceled: false,
    isPropagationAllowed: true,
    trigger: undefined,
    preventUnmountOnClose: () => {},
  };
}

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: DialogPrimitive.Root.Props) {
  const dialogId = React.useId();
  const isControlled = open !== undefined;
  const [internalOpen, setInternalOpen] = React.useState(Boolean(defaultOpen));
  const currentOpen = isControlled ? Boolean(open) : internalOpen;

  const hasHistoryEntryRef = React.useRef(false);
  const closedByPopstateRef = React.useRef(false);
  const prevOpenRef = React.useRef(false);
  const onOpenChangeRef = React.useRef(onOpenChange);

  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const handleOpenChange = React.useCallback<
    NonNullable<DialogPrimitive.Root.Props["onOpenChange"]>
  >(
    (nextOpen, eventDetails) => {
      onOpenChangeRef.current?.(nextOpen, eventDetails);
      if (!isControlled && !eventDetails.isCanceled) {
        setInternalOpen(nextOpen);
      }
    },
    [isControlled],
  );

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (currentOpen) {
      const closeFromPopstate = () => {
        if (modalHistoryStack[modalHistoryStack.length - 1] !== dialogId) {
          return;
        }
        modalHistoryStack.pop();
        hasHistoryEntryRef.current = false;
        closedByPopstateRef.current = true;
        if (!isControlled) {
          setInternalOpen(false);
        }
        onOpenChangeRef.current?.(false, createPopstateChangeEventDetails());
      };

      modalPopstateHandlers.set(dialogId, closeFromPopstate);
      ensurePopstateListener();

      if (!hasHistoryEntryRef.current) {
        hasHistoryEntryRef.current = true;
        closedByPopstateRef.current = false;
        modalHistoryStack.push(dialogId);
        const currentState =
          window.history.state && typeof window.history.state === "object"
            ? window.history.state
            : {};
        window.history.pushState(
          { ...currentState, __vbModalId: dialogId },
          "",
          window.location.href,
        );
      } else if (!modalHistoryStack.includes(dialogId)) {
        // Restore stack entry if effect re-runs (e.g. Strict Mode) without pushing duplicate history
        modalHistoryStack.push(dialogId);
      }

      prevOpenRef.current = true;

      return () => {
        modalPopstateHandlers.delete(dialogId);
        removeDialogFromStack(dialogId);
        detachPopstateListenerIfIdle();
      };
    }

    if (prevOpenRef.current) {
      removeDialogFromStack(dialogId);
      if (!closedByPopstateRef.current && hasHistoryEntryRef.current) {
        hasHistoryEntryRef.current = false;
        const currentState = window.history.state as {
          __vbModalId?: string;
        } | null;
        if (currentState?.__vbModalId === dialogId) {
          pendingProgrammaticBacks += 1;
          ensurePopstateListener();
          window.history.back();
        }
      }
      closedByPopstateRef.current = false;
    }

    prevOpenRef.current = false;
    detachPopstateListenerIfIdle();
  }, [currentOpen, dialogId, isControlled]);

  return (
    <DialogPrimitive.Root
      data-slot="dialog"
      {...props}
      open={currentOpen}
      onOpenChange={handleOpenChange}
    />
  );
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
}) {
  const hasCustomMaxWidth =
    typeof className === "string" &&
    (className.includes("max-w-") || className.includes("sm:max-w-"));

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-1.5rem)] max-h-[92dvh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 sm:p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          !hasCustomMaxWidth && "sm:max-w-lg",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                type="button"
                variant="ghost"
                aria-label="Fechar"
                className="absolute top-2.5 right-2.5 h-10 w-10 rounded-full"
                size="icon"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Fechar</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-base leading-none font-medium",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
