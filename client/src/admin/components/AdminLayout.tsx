import { Outlet, Navigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useAdminTheme } from "../context/AdminThemeContext";

const AdminLayout = () => {
    const { isDark } = useAdminTheme();
    const token = localStorage.getItem("adminToken");

    if (!token) {
        return <Navigate to="/admin/login" replace />;
    }

    return (
        <div className={`flex h-screen overflow-hidden font-roboto transition-colors duration-200 ${isDark ? "bg-slate-950 text-slate-100" : "bg-gray-50/50 text-slate-800"} print:bg-white print:h-auto print:min-h-0 print:overflow-visible print:block`}>
            <div className="h-full shrink-0 print:hidden">
                <Sidebar />
            </div>
            <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print:h-auto print:overflow-visible print:block">
                <div className="shrink-0 print:hidden">
                    <Topbar />
                </div>
                <main className="p-8 flex-1 min-h-0 overflow-y-auto overscroll-contain print:overflow-visible print:p-0 print:m-0">
                    <div className="max-w-7xl mx-auto print:max-w-none print:m-0 print:p-0">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
};

export default AdminLayout;
