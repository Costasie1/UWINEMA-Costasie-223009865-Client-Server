
"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Recycle,
  LayoutDashboard,
  Package,
  Gift,
  LogOut,
  PlusCircle,
  Leaf,
  Award,
  Menu,
  X,
  Loader2,
  History,
  CheckCircle,
  Clock,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Role = "resident" | "collector";
type Page =
  | "Dashboard"
  | "Collections"
  | "Record Collection"
  | "My Points"
  | "Rewards"
  | "My Redemptions";

type Collection = {
  id: number;
  resident_id: string | null;
  collector_id: string;
  material_id: number;
  weight_kg: number;
  points_earned: number;
  collection_date: string;
  donor_name?: string | null;
  status?: string;
};

type Material = {
  id: number;
  material_name: string;
  points_per_kg: number;
};

type Reward = {
  id: number;
  reward_name: string;
  description: string | null;
  points_required: number;
  quantity_available: number;
};

type Resident = {
  id: string;
  full_name: string | null;
};

type Redemption = {
  id: number;
  resident_id: string;
  reward_id: number;
  points_spent: number;
  quantity: number;
  status: string;
  requested_at?: string;
  updated_at?: string;
};

export default function Home() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loginRole, setLoginRole] = useState<Role | "">("");
  const [registerRole, setRegisterRole] = useState<Role>("resident");

  const [role, setRole] = useState<Role>("resident");
  const [userId, setUserId] = useState("");
  const [page, setPage] = useState<Page>("Dashboard");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [collections, setCollections] = useState<Collection[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);

  const [mobileMenu, setMobileMenu] = useState(false);

  const [residentId, setResidentId] = useState("");
  const [donorName, setDonorName] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [weight, setWeight] = useState("");
  const [collectionDate, setCollectionDate] = useState("");
  const [collectionStatus, setCollectionStatus] = useState("Collected");

  const [residents, setResidents] = useState<Resident[]>([]);
  const [residentsLoading, setResidentsLoading] = useState(false);
  const [residentLoadError, setResidentLoadError] = useState("");

  // Restore Supabase session
  useEffect(() => {
    setCollectionDate(new Date().toISOString().slice(0, 10));

    async function checkSession() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (data.session?.user) {
          await loadUser(data.session.user.id);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not restore session."
        );
      } finally {
        setLoading(false);
      }
    }

    checkSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT" || !session) {
          setLoggedIn(false);
          setUserId("");
        }
      }
    );

    return () => authListener.subscription.unsubscribe();
  }, []);

  async function loadUser(id: string) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", id)
      .single();

    if (profileError) throw profileError;

    if (profile.role !== "resident" && profile.role !== "collector") {
      throw new Error("Your account has an invalid role.");
    }

    setUserId(profile.id);
    setFullName(profile.full_name || "");
    setRole(profile.role as Role);
    setLoggedIn(true);
    setPage("Dashboard");

    await loadSystemData(id, profile.role as Role);
  }

  async function loadSystemData(id: string, currentRole: Role) {
    const [materialResult, rewardResult] = await Promise.all([
      supabase
        .from("recycling_materials")
        .select("*")
        .order("material_name"),
      supabase
        .from("rewards")
        .select("*")
        .order("points_required"),
    ]);

    if (materialResult.error) {
      console.error("Materials error:", materialResult.error.message);
    } else {
      setMaterials(materialResult.data || []);
    }

    if (rewardResult.error) {
      console.error("Rewards error:", rewardResult.error.message);
    } else {
      setRewards(rewardResult.data || []);
    }

    let collectionQuery = supabase
      .from("collections")
      .select("*")
      .order("collection_date", { ascending: false });

    if (currentRole === "resident") {
      collectionQuery = collectionQuery.eq("resident_id", id);
    } else {
      collectionQuery = collectionQuery.eq("collector_id", id);
    }

    const collectionResult = await collectionQuery;

    if (collectionResult.error) {
      console.error("Collections error:", collectionResult.error.message);
      setCollections([]);
    } else {
      setCollections(collectionResult.data || []);
    }

    if (currentRole === "collector") {
      setResidentsLoading(true);
      setResidentLoadError("");

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "resident")
        .order("full_name");

      if (error) {
        console.error("Residents error:", error.message);
        setResidents([]);
        setResidentLoadError(
          "Could not load residents. Check profiles table permissions (RLS)."
        );
      } else {
        setResidents(data || []);
      }

      setResidentsLoading(false);
      setRedemptions([]);
    } else {
      setResidents([]);
      setResidentLoadError("");

      const { data, error } = await supabase
        .from("reward_redemptions")
        .select("*")
        .eq("resident_id", id)
        .order("requested_at", { ascending: false });

      if (error) {
        console.error("Redemptions error:", error.message);
        setRedemptions([]);
      } else {
        setRedemptions(data || []);
      }
    }
  }

  // Login
  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setAuthLoading(true);

    try {
      if (!loginRole) {
        throw new Error("Please choose Resident or Collector.");
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;
      if (!data.user) throw new Error("User account could not be found.");

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .single();

      if (profileError) throw profileError;

      if (profile.role !== loginRole) {
        await supabase.auth.signOut();
        throw new Error(
          `This account is registered as ${profile.role}. Please choose ${profile.role} and try again.`
        );
      }

      await loadUser(data.user.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  // Registration
  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setAuthLoading(true);

    try {
      if (!fullName.trim()) {
        throw new Error("Please enter your full name.");
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role: registerRole,
          },
        },
      });

      if (error) throw error;

      if (data.session && data.user) {
        await loadUser(data.user.id);
        setSuccess(`Account created successfully as ${registerRole}.`);
      } else {
        setSuccess(
          `Registration successful as ${registerRole}. Please check your email to confirm your account.`
        );
        setAuthMode("login");
        setPassword("");
        setLoginRole(registerRole);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  // Forgot password
  async function handleForgotPassword() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }

    setError("");
    setSuccess("");
    setAuthLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/`,
        }
      );

      if (error) throw error;
      setSuccess("Password recovery email sent. Check your inbox.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recovery request failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  // Logout
  async function handleLogout() {
    setAuthLoading(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      setAuthLoading(false);
      return;
    }

    setLoggedIn(false);
    setUserId("");
    setEmail("");
    setPassword("");
    setFullName("");
    setCollections([]);
    setMaterials([]);
    setRewards([]);
    setRedemptions([]);
    setResidents([]);
    setPage("Dashboard");
    setError("");
    setSuccess("");
    setAuthLoading(false);
  }

  // Record collection
  async function handleRecordCollection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!materialId || !weight || !donorName.trim() || !residentId) {
      setError("Please complete all collection fields.");
      return;
    }

    const normalize = (name: string) =>
      name.trim().toLowerCase().replace(/s$/, "");

    const selectedMaterial = materials.find(
      (material) =>
        normalize(material.material_name) === normalize(materialId)
    );

    if (!selectedMaterial) {
      setError(
        "This material is not configured in the recycling_materials table."
      );
      return;
    }

    const kg = Number(weight);

    if (!Number.isFinite(kg) || kg <= 0) {
      setError("Weight must be greater than zero.");
      return;
    }

    const points = Math.round(kg * selectedMaterial.points_per_kg);

    setAuthLoading(true);

    try {
      const { error } = await supabase.from("collections").insert({
        resident_id: residentId,
        collector_id: userId,
        donor_name: donorName.trim(),
        material_id: selectedMaterial.id,
        weight_kg: kg,
        points_earned: points,
        collection_date: collectionDate,
        status: collectionStatus,
      });

      if (error) throw error;

      setSuccess(`Collection saved! ${points} points earned.`);
      setDonorName("");
      setResidentId("");
      setMaterialId("");
      setWeight("");
      setCollectionDate(new Date().toISOString().slice(0, 10));
      setCollectionStatus("Collected");

      await loadSystemData(userId, role);
      setPage("Collections");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save collection."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  // Calculate earned and spent points
  const totalKg = collections.reduce(
    (total, item) => total + Number(item.weight_kg || 0),
    0
  );

  const totalPoints = collections.reduce(
    (total, item) => total + Number(item.points_earned || 0),
    0
  );

  const pointsSpent = redemptions
    .filter((item) =>
      ["Pending", "Approved", "Fulfilled"].includes(item.status)
    )
    .reduce((total, item) => total + Number(item.points_spent || 0), 0);

  const availablePoints = Math.max(0, totalPoints - pointsSpent);

  // Redeem reward
  async function handleRedeemReward(rewardId: number) {
    if (role !== "resident") return;

    const reward = rewards.find((item) => item.id === rewardId);
    if (!reward) {
      setError("Reward not found.");
      return;
    }

    if (reward.quantity_available < 1) {
      setError("This reward is out of stock.");
      return;
    }

    if (availablePoints < reward.points_required) {
      setError("You do not have enough points for this reward.");
      return;
    }

    const confirmed = window.confirm(
      `Redeem ${reward.reward_name} for ${reward.points_required} points?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setAuthLoading(true);

    try {



      const { data, error } = await supabase.rpc("redeem_reward", {
  p_reward_id: reward.id,
  p_quantity: 1,
});

if (error) {
  console.error("SUPABASE REDEMPTION ERROR:", error);
  throw error;
}

console.log("REDEMPTION RESULT:", data);


      setSuccess(
        `Your request for ${data.reward_name} was submitted. ${data.points_spent} points used. Status: ${data.status}.`
      );

      await loadSystemData(userId, role);
      setPage("My Redemptions");
    }  catch (err) {
  console.error("REDEEM REWARD ERROR:", err);

  setError(
    err instanceof Error
      ? err.message
      : JSON.stringify(err)
  );
} finally {
  setAuthLoading(false);
} 
  }

  const navItems: Page[] =
    role === "collector"
      ? ["Dashboard", "Collections", "Record Collection", "Rewards"]
      : [
          "Dashboard",
          "Collections",
          "My Points",
          "Rewards",
          "My Redemptions",
        ];

  function navigate(nextPage: Page) {
    setPage(nextPage);
    setMobileMenu(false);
    setError("");
    setSuccess("");
  }

  // Loading
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <Loader2 className="animate-spin text-green-600" size={40} />
      </div>
    );
  }

  // Login and registration
  if (!loggedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
          <div className="mb-6 flex justify-center">
            <div className="rounded-xl bg-green-600 p-4 text-white">
              <Recycle size={36} />
            </div>
          </div>

          <h1 className="text-center text-2xl font-bold text-gray-800">
            EcoRewards
          </h1>
          <p className="mt-2 text-center text-sm text-gray-500">
            Waste Recycling Rewards Platform
          </p>

          <h2 className="mt-8 text-xl font-semibold text-gray-800">
            {authMode === "login" ? "Welcome Back" : "Create Account"}
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {authMode === "login"
              ? "Login to your account"
              : "Choose Resident or Collector when creating your account"}
          </p>

          <form
            onSubmit={authMode === "login" ? handleLogin : handleRegister}
            className="mt-6 space-y-4"
          >
            {authMode === "register" && (
              <>
                <input
                  type="text"
                  placeholder="Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 text-gray-800 outline-none focus:border-green-600"
                />

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Register as
                  </label>
                  <select
                    value={registerRole}
                    onChange={(e) =>
                      setRegisterRole(e.target.value as Role)
                    }
                    className="w-full rounded-lg border border-gray-200 px-4 py-3 text-gray-800"
                  >
                    <option value="resident">Resident</option>
                    <option value="collector">Collector</option>
                  </select>
                </div>
              </>
            )}

            {authMode === "login" && (
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Login as
                </label>
                <select
                  value={loginRole}
                  onChange={(e) =>
                    setLoginRole(e.target.value as Role | "")
                  }
                  required
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 text-gray-800"
                >
                  <option value="">Choose Resident or Collector</option>
                  <option value="resident">Resident</option>
                  <option value="collector">Collector</option>
                </select>
              </div>
            )}

            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-gray-800 outline-none focus:border-green-600"
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-gray-800 outline-none focus:border-green-600"
            />

            {authMode === "login" && (
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-sm text-green-700 hover:underline"
              >
                Forgot Password?
              </button>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {success && (
              <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-60"
            >
              {authLoading && <Loader2 size={18} className="animate-spin" />}
              {authLoading
                ? "Please wait..."
                : authMode === "login"
                  ? "Login"
                  : "Create Account"}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-gray-600">
            {authMode === "login"
              ? "Don't have an account? "
              : "Already have an account? "}
            <button
              onClick={() => {
                setAuthMode(authMode === "login" ? "register" : "login");
                setError("");
                setSuccess("");
                setPassword("");
                setLoginRole("");
                setRegisterRole("resident");
              }}
              className="font-semibold text-green-700 hover:underline"
            >
              {authMode === "login" ? "Register here" : "Back to Login"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Main application
  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile header */}
      <header className="flex items-center justify-between bg-green-800 px-5 py-4 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <Recycle size={25} />
          <span className="font-bold">EcoRewards</span>
        </div>
        <button onClick={() => setMobileMenu(!mobileMenu)}>
          {mobileMenu ? <X size={25} /> : <Menu size={25} />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-green-900 text-white transition-transform lg:translate-x-0 ${
          mobileMenu ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-green-800 p-6">
            <Recycle size={30} />
            <div>
              <h1 className="font-bold">EcoRewards</h1>
              <p className="text-xs text-green-200">Recycling Platform</p>
            </div>
          </div>

          <div className="px-6 py-5">
            <p className="text-xs uppercase text-green-300">Logged in as</p>
            <p className="mt-1 truncate font-semibold">
              {fullName || email}
            </p>
            <span className="mt-2 inline-block rounded-full bg-green-700 px-3 py-1 text-xs capitalize">
              {role}
            </span>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3">
            {navItems.map((item) => {
              const Icon =
                item === "Dashboard"
                  ? LayoutDashboard
                  : item === "Collections"
                    ? Package
                    : item === "Record Collection"
                      ? PlusCircle
                      : item === "My Points"
                        ? Award
                        : item === "My Redemptions"
                          ? History
                          : Gift;

              return (
                <button
                  key={item}
                  onClick={() => navigate(item)}
                  className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left ${
                    page === item
                      ? "bg-green-700 text-white"
                      : "text-green-100 hover:bg-green-800"
                  }`}
                >
                  <Icon size={20} />
                  {item}
                </button>
              );
            })}
          </nav>

          <button
            onClick={handleLogout}
            disabled={authLoading}
            className="m-4 flex items-center gap-3 rounded-lg px-4 py-3 text-green-100 hover:bg-green-800"
          >
            <LogOut size={20} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-h-screen lg:ml-64">
        <header className="hidden items-center justify-between bg-white px-8 py-5 shadow-sm lg:flex">
          <h1 className="text-xl font-bold text-gray-800">{page}</h1>
          <div className="text-sm text-gray-500">
            Welcome, {fullName || email}
          </div>
        </header>

        <div className="p-4 sm:p-8">
          {error && (
            <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
              {error}
              <button
                onClick={() => setError("")}
                className="ml-3 font-bold"
              >
                ×
              </button>
            </div>
          )}

          {success && (
            <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-800">
              {success}
              <button
                onClick={() => setSuccess("")}
                className="ml-3 font-bold"
              >
                ×
              </button>
            </div>
          )}

          {/* Dashboard */}
          {page === "Dashboard" && (
            <>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-800">
                  {role === "resident" ? "Resident Dashboard" : "Collector Dashboard"}
                </h2>
                <p className="mt-1 text-gray-500">
                  {role === "resident"
                    ? "Track your recycling activities and rewards."
                    : "Manage recycling collections and resident contributions."}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard
                  title="Total Collections"
                  value={collections.length}
                  icon={<Package size={25} />}
                />
                <StatCard
                  title="Total Weight (kg)"
                  value={totalKg.toFixed(2)}
                  icon={<Leaf size={25} />}
                />
                <StatCard
                  title={role === "resident" ? "Points Available" : "Points Awarded"}
                  value={role === "resident" ? availablePoints : totalPoints}
                  icon={<Award size={25} />}
                />
              </div>

              {role === "resident" && (
                <div className="mt-6 rounded-xl bg-green-700 p-6 text-white shadow-sm">
                  <p className="text-sm text-green-100">Your available points</p>
                  <h3 className="mt-2 text-4xl font-bold">
                    {availablePoints}
                  </h3>
                  <p className="mt-2 text-sm text-green-100">
                    {pointsSpent} points used or reserved for reward requests
                  </p>
                  <button
                    onClick={() => navigate("Rewards")}
                    className="mt-4 rounded-lg bg-white px-5 py-2 font-semibold text-green-800 hover:bg-green-50"
                  >
                    Explore Rewards
                  </button>
                </div>
              )}

              {role === "collector" && (
                <div className="mt-6 rounded-xl bg-white p-6 shadow-sm">
                  <h3 className="font-bold text-gray-800">Registered Residents</h3>
                  <p className="mt-2 text-3xl font-bold text-green-700">
                    {residents.length}
                  </p>
                </div>
              )}

              <div className="mt-8 rounded-xl bg-white p-6 shadow-sm">
                <h3 className="mb-4 font-bold text-gray-800">
                  Recent Collections
                </h3>
                <CollectionTable
                  collections={collections}
                  materials={materials}
                  residents={residents}
                  showResident={role === "collector"}
                />
              </div>
            </>
          )}

          {/* Collections */}
          {page === "Collections" && (
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-xl font-bold text-gray-800">
                Collection History
              </h2>
              <CollectionTable
                collections={collections}
                materials={materials}
                residents={residents}
                showResident={role === "collector"}
              />
            </div>
          )}

          {/* Record collection */}
          {page === "Record Collection" && role === "collector" && (
            <div className="max-w-xl rounded-xl bg-white p-6 shadow-sm">
              <h2 className="mb-2 text-xl font-bold text-gray-800">
                Record a Recycling Collection
              </h2>
              <p className="mb-6 text-sm text-gray-500">
                Enter the donor, resident, material, weight, date and status.
              </p>

              <form onSubmit={handleRecordCollection} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Donor Name
                  </label>
                  <input
                    type="text"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    required
                    placeholder="Enter the name of the person who brought waste"
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Link to Resident Account
                  </label>
                  <select
                    value={residentId}
                    onChange={(e) => setResidentId(e.target.value)}
                    required
                    disabled={residentsLoading}
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  >
                    <option value="">
                      {residentsLoading
                        ? "Loading residents..."
                        : "Choose resident account"}
                    </option>
                    {residents.map((resident) => (
                      <option key={resident.id} value={resident.id}>
                        {resident.full_name || "Unnamed Resident"}
                      </option>
                    ))}
                  </select>
                  {residentLoadError && (
                    <p className="mt-1 text-sm text-red-600">
                      {residentLoadError}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Material
                  </label>
                  <select
                    value={materialId}
                    onChange={(e) => setMaterialId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  >
                    <option value="">Select Material</option>
                    <option value="Plastic">Plastic</option>
                    <option value="Glass">Glass</option>
                    <option value="Paper">Paper</option>
                    <option value="Metal">Metal</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    required
                    placeholder="Enter weight in kg"
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Collection Date
                  </label>
                  <input
                    type="date"
                    value={collectionDate}
                    onChange={(e) => setCollectionDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Collection Status
                  </label>
                  <select
                    value={collectionStatus}
                    onChange={(e) => setCollectionStatus(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 p-3 text-gray-800"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Collected">Collected</option>
                    <option value="Verified">Verified</option>
                  </select>
                </div>

                {materialId && weight && (
                  <div className="rounded-lg bg-green-50 p-4 text-green-800">
                    Estimated Points:{" "}
                    {Math.round(
                      Number(weight) *
                        (materials.find(
                          (m) =>
                            m.material_name.trim().toLowerCase().replace(/s$/, "") ===
                            materialId.trim().toLowerCase().replace(/s$/, "")
                        )?.points_per_kg || 0)
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || residentsLoading}
                  className="w-full rounded-lg bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                >
                  {authLoading ? "Saving..." : "Save Collection"}
                </button>
              </form>
            </div>
          )}

          {/* My points */}
          {page === "My Points" && role === "resident" && (
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <Award className="text-green-600" size={30} />
                <div>
                  <h2 className="text-xl font-bold text-gray-800">My Points</h2>
                  <p className="text-sm text-gray-500">
                    Your earned and available recycling points
                  </p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <PointCard title="Total Earned" value={totalPoints} />
                <PointCard title="Points Used" value={pointsSpent} />
                <PointCard title="Available Points" value={availablePoints} />
              </div>

              <div className="mt-6">
                <h3 className="mb-3 font-semibold text-gray-800">
                  Your Recycling History
                </h3>
                <CollectionTable
                  collections={collections}
                  materials={materials}
                  residents={residents}
                />
              </div>
            </div>
          )}

          {/* Rewards */}
          {page === "Rewards" && (
            <div>
              <h2 className="mb-2 text-2xl font-bold text-gray-800">
                Rewards Catalogue
              </h2>
              <p className="mb-6 text-gray-500">
                Explore rewards available in our recycling programme.
              </p>

              {role === "resident" && (
                <div className="mb-6 rounded-xl bg-green-50 p-5">
                  <p className="text-sm text-green-700">Your available points</p>
                  <p className="text-3xl font-bold text-green-800">
                    {availablePoints}
                  </p>
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {rewards.map((reward) => (
                  <div
                    key={reward.id}
                    className="overflow-hidden rounded-xl bg-white shadow-sm"
                  >
                    <div className="overflow-hidden bg-green-50">
                      <img
                        src={getRewardImage(reward.reward_name)}
                        alt={reward.reward_name}
                        className="h-48 w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src =
                            "https://images.unsplash.com/photo-1543168256-418811576931?auto=format&fit=crop&w=900&q=80";
                        }}
                      />
                    </div>

                    <div className="p-6">
                      <h3 className="font-bold text-gray-800">
                        {reward.reward_name}
                      </h3>
                      <p className="mt-2 text-sm text-gray-500">
                        {reward.description || "Available reward"}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <span className="font-bold text-green-700">
                          {reward.points_required} points
                        </span>
                        <span className="text-xs text-gray-500">
                          Stock: {reward.quantity_available}
                        </span>
                      </div>

                      {role === "resident" && (
                        <button
                          onClick={() => handleRedeemReward(reward.id)}
                          disabled={
                            authLoading ||
                            reward.quantity_available < 1 ||
                            availablePoints < reward.points_required
                          }
                          className="mt-5 w-full rounded-lg bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                        >
                          {reward.quantity_available < 1
                            ? "Out of Stock"
                            : availablePoints < reward.points_required
                              ? "Not Enough Points"
                              : authLoading
                                ? "Please wait..."
                                : "Redeem Reward"}
                        </button>
                      )}

                      {role === "collector" && (
                        <p className="mt-5 rounded-lg bg-gray-50 p-3 text-center text-sm text-gray-500">
                          Available reward
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {rewards.length === 0 && (
                <div className="rounded-xl bg-white p-6 text-gray-500">
                  No rewards available.
                </div>
              )}
            </div>
          )}

          {/* Redemption history */}
          {page === "My Redemptions" && role === "resident" && (
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-3">
                <History className="text-green-600" size={28} />
                <div>
                  <h2 className="text-xl font-bold text-gray-800">
                    My Redemption History
                  </h2>
                  <p className="text-sm text-gray-500">
                    Check the status of your reward requests.
                  </p>
                </div>
              </div>

              <div className="mb-5 rounded-lg bg-green-50 p-4">
                <p className="text-sm text-green-700">Available Points</p>
                <p className="text-2xl font-bold text-green-800">
                  {availablePoints}
                </p>
              </div>

              {redemptions.length === 0 ? (
                <div className="rounded-lg bg-gray-50 p-8 text-center text-gray-500">
                  You have not requested any rewards yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead>
                      <tr className="border-b bg-gray-50 text-gray-600">
                        <th className="px-4 py-3">Reward</th>
                        <th className="px-4 py-3">Quantity</th>
                        <th className="px-4 py-3">Points Spent</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {redemptions.map((redemption) => {
                        const reward = rewards.find(
                          (item) => item.id === redemption.reward_id
                        );

                        return (
                          <tr key={redemption.id} className="border-b">
                            <td className="px-4 py-3 font-medium text-gray-800">
                              {reward?.reward_name || `Reward #${redemption.reward_id}`}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {redemption.quantity}
                            </td>
                            <td className="px-4 py-3 font-semibold text-green-700">
                              {redemption.points_spent}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {redemption.requested_at
                                ? new Date(redemption.requested_at).toLocaleDateString()
                                : "—"}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={redemption.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// Reward image helper
function getRewardImage(rewardName: string) {
  const name = rewardName.toLowerCase();

  if (name.includes("soap") || name.includes("detergent") || name.includes("clean")) {
    return "https://images.unsplash.com/photo-1600857544200-b2f3a2b6b5f0?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("bag") || name.includes("shopping")) {
    return "https://images.unsplash.com/photo-1590874103328-eac38a4b7e9a?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("bottle") || name.includes("water")) {
    return "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("book") || name.includes("notebook")) {
    return "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("food") || name.includes("meal") || name.includes("rice")) {
    return "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("airtime") || name.includes("phone") || name.includes("data")) {
    return "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("shirt") || name.includes("cloth") || name.includes("t-shirt")) {
    return "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80";
  }
  if (name.includes("plant") || name.includes("seed") || name.includes("tree")) {
    return "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=900&q=80";
  }

  return "https://images.unsplash.com/photo-1543168256-418811576931?auto=format&fit=crop&w=900&q=80";
}

// Statistics card
function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string | number;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-white p-6 shadow-sm">
      <div>
        <p className="text-sm text-gray-500">{title}</p>
        <h3 className="mt-2 text-2xl font-bold text-gray-800">{value}</h3>
      </div>
      <div className="rounded-xl bg-green-50 p-3 text-green-700">
        {icon}
      </div>
    </div>
  );
}

// Points card
function PointCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="rounded-xl bg-gray-50 p-5">
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-2 text-2xl font-bold text-green-700">{value}</p>
    </div>
  );
}

// Redemption status badge
function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  const style =
    normalized === "fulfilled"
      ? "bg-green-100 text-green-700"
      : normalized === "approved"
        ? "bg-blue-100 text-blue-700"
        : normalized === "rejected"
          ? "bg-red-100 text-red-700"
          : "bg-yellow-100 text-yellow-700";

  const Icon =
    normalized === "fulfilled" || normalized === "approved"
      ? CheckCircle
      : Clock;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${style}`}>
      <Icon size={13} />
      {status}
    </span>
  );
}

// Collection table
function CollectionTable({
  collections,
  materials,
  residents,
  showResident = false,
}: {
  collections: Collection[];
  materials: Material[];
  residents: Resident[];
  showResident?: boolean;
}) {
  if (collections.length === 0) {
    return (
      <div className="rounded-lg bg-gray-50 p-8 text-center text-gray-500">
        No collections recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-left text-sm">
        <thead>
          <tr className="border-b bg-gray-50 text-gray-600">
            <th className="px-4 py-3">Donor Name</th>
            {showResident && <th className="px-4 py-3">Resident</th>}
            <th className="px-4 py-3">Material</th>
            <th className="px-4 py-3">Weight (kg)</th>
            <th className="px-4 py-3">Points</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {collections.map((collection) => {
            const material = materials.find(
              (item) => item.id === collection.material_id
            );
            const resident = residents.find(
              (item) => item.id === collection.resident_id
            );

            return (
              <tr key={collection.id} className="border-b">
                <td className="px-4 py-3 font-medium text-gray-800">
                  {collection.donor_name || "—"}
                </td>

                {showResident && (
                  <td className="px-4 py-3 text-gray-700">
                    {resident?.full_name || "Resident"}
                  </td>
                )}

                <td className="px-4 py-3 font-medium text-gray-800">
                  {material?.material_name || "Unknown"}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {Number(collection.weight_kg).toFixed(2)}
                </td>
                <td className="px-4 py-3 font-semibold text-green-700">
                  {collection.points_earned}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {new Date(collection.collection_date).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {collection.status || "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
