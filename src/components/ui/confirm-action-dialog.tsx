"use client";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";

export function ConfirmActionDialog({ open, title, description, actionLabel, pending, onCancel, onConfirm }:{
  open:boolean; title:string; description:string; actionLabel:string; pending:boolean;
  onCancel:()=>void; onConfirm:()=>void;
}) {
  return <Dialog open={open} onOpenChange={next => { if (!next && !pending) onCancel(); }}>
    <DialogContent showCloseButton={!pending}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Batal</Button>
        <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>{pending?"Memproses…":actionLabel}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
