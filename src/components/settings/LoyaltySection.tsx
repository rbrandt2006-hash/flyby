import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plane, Hotel, Plus, Pencil, Trash2, Award } from "lucide-react";
import { useLoyaltyPrograms, LoyaltyProgram } from "@/hooks/useLoyaltyPrograms";
import { cn } from "@/lib/utils";

const AIRLINE_PRESETS = [
  "United MileagePlus",
  "Delta SkyMiles",
  "American AAdvantage",
  "Alaska Mileage Plan",
  "Southwest Rapid Rewards",
  "JetBlue TrueBlue",
  "British Airways Executive Club",
  "Lufthansa Miles & More",
  "Air France/KLM Flying Blue",
  "Emirates Skywards",
];
const HOTEL_PRESETS = [
  "Marriott Bonvoy",
  "Hilton Honors",
  "World of Hyatt",
  "IHG One Rewards",
  "Accor ALL",
  "Wyndham Rewards",
  "Choice Privileges",
  "Best Western Rewards",
];

interface FormState {
  kind: "airline" | "hotel";
  program_name: string;
  member_id: string;
  status: string;
}

const emptyForm: FormState = { kind: "airline", program_name: "", member_id: "", status: "" };

/** "XY1234567" → "•••• 4567": enough to recognise it without showing it all. */
const masked = (id: string) => (id.length > 4 ? `•••• ${id.slice(-4)}` : id);

/** What Flyby actually does with this membership, in one line. */
function howItsUsed(p: LoyaltyProgram): string {
  if (p.kind === "airline") {
    const rank = p.status?.trim()
      ? `Flights on this airline rank higher when Flyby plans a trip, and higher still for your ${p.status.trim()} status.`
      : "Flights on this airline rank higher when Flyby plans a trip.";
    const miles = p.member_id
      ? " Your number is added when you book a fare that accepts it, so the trip earns miles."
      : " Add your member ID and it's added to fares that accept it when you book.";
    return rank + miles;
  }
  return "Hotels in this program are listed first when Flyby plans a trip. Give your member number at the hotel's checkout to earn points.";
}

export function LoyaltySection() {
  const { programs, isLoading, isSaving, add, update, remove } = useLoyaltyPrograms();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LoyaltyProgram | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [confirmDelete, setConfirmDelete] = useState<LoyaltyProgram | null>(null);

  const presets = form.kind === "airline" ? AIRLINE_PRESETS : HOTEL_PRESETS;

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };
  const openEdit = (p: LoyaltyProgram) => {
    setEditing(p);
    setForm({ kind: p.kind, program_name: p.program_name, member_id: p.member_id ?? "", status: p.status ?? "" });
    setDialogOpen(true);
  };
  const handleSubmit = async () => {
    if (!form.program_name.trim()) return;
    const values = {
      kind: form.kind,
      program_name: form.program_name.trim(),
      member_id: form.member_id.trim() || null,
      status: form.status.trim().slice(0, 60) || null,
    };
    if (editing) {
      await update(editing.id, values);
    } else {
      await add(values);
    }
    setDialogOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Loyalty Programs</h2>
          <p className="text-muted-foreground text-sm mt-1 max-w-xl">
            Your airline and hotel memberships. Flyby favors these airlines and hotels when it plans a trip,
            and adds your airline number to bookings that accept it. Airlines don't share balances with
            Flyby, so none are shown here.
          </p>
        </div>
        <Button onClick={openAdd} className="shrink-0">
          <Plus className="w-4 h-4 mr-2" /> Add program
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-32" />
            </Card>
          ))}
        </div>
      ) : programs.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-3">
              <Plane className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="font-medium text-foreground">No loyalty programs yet</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
              Add your frequent flyer and hotel memberships so Flyby favors them when it plans your trips.
            </p>
            <Button onClick={openAdd} className="mt-4" variant="outline">
              <Plus className="w-4 h-4 mr-2" /> Add your first program
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {programs.map(p => {
            const Icon = p.kind === "airline" ? Plane : Hotel;
            return (
              <Card key={p.id} className="overflow-hidden">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                        p.kind === "airline" ? "bg-sky-500/10" : "bg-amber-500/10"
                      )}>
                        <Icon className={cn(
                          "w-5 h-5",
                          p.kind === "airline" ? "text-sky-600" : "text-amber-600"
                        )} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium text-foreground truncate">{p.program_name}</p>
                          {p.status?.trim() && (
                            <Badge variant="secondary" className="text-xs gap-1">
                              <Award className="w-3 h-3" /> {p.status}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {p.member_id ? `Member ${masked(p.member_id)}` : "No member ID saved"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(p)} aria-label={`Edit ${p.program_name}`}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => setConfirmDelete(p)} aria-label={`Remove ${p.program_name}`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{howItsUsed(p)}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit program" : "Add loyalty program"}</DialogTitle>
            <DialogDescription>
              Flyby uses these when it ranks flights and hotels for your trips.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={form.kind}
                onValueChange={(v: "airline" | "hotel") => setForm(f => ({ ...f, kind: v, program_name: "" }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="airline">Airline</SelectItem>
                  <SelectItem value="hotel">Hotel</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Program</Label>
              <Select
                value={presets.includes(form.program_name) ? form.program_name : "__custom__"}
                onValueChange={(v) => setForm(f => ({ ...f, program_name: v === "__custom__" ? "" : v }))}
              >
                <SelectTrigger><SelectValue placeholder="Choose a program" /></SelectTrigger>
                <SelectContent>
                  {presets.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                  <SelectItem value="__custom__">Other (enter name)</SelectItem>
                </SelectContent>
              </Select>
              {!presets.includes(form.program_name) && (
                <Input
                  placeholder="Program name"
                  value={form.program_name}
                  onChange={e => setForm(f => ({ ...f, program_name: e.target.value }))}
                />
              )}
            </div>
            <div className="space-y-2">
              <Label>Member ID <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input
                placeholder="e.g. XY1234567"
                value={form.member_id}
                onChange={e => setForm(f => ({ ...f, member_id: e.target.value }))}
              />
              {form.kind === "airline" && (
                <p className="text-xs text-muted-foreground">Added to flights you book in Flyby when the fare accepts it.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Status <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input
                placeholder={form.kind === "airline" ? "e.g. Gold, Platinum, 1K" : "e.g. Gold Elite, Diamond"}
                value={form.status}
                maxLength={60}
                onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
              />
              {form.kind === "airline" && (
                <p className="text-xs text-muted-foreground">With status, this airline's flights rank higher still.</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isSaving || !form.program_name.trim()}>
              {isSaving ? "Saving…" : editing ? "Save changes" : "Add program"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this loyalty program?</AlertDialogTitle>
            <AlertDialogDescription>
              Flyby will stop favoring {confirmDelete?.program_name} when it plans trips. You can add it again anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (confirmDelete) await remove(confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
