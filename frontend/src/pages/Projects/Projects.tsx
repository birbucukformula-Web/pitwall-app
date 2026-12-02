
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../api/auth";
import { metadataApi } from "../../api/metadata";
import { getPermissions } from "../../utils/permissions";

import {
  ChevronDown,
  ArrowRight,
  Building2,
  Eye,
  Layers3,
  FolderOpen,
  CheckSquare,
  Lock,
  MessageCircle,
  Users,
} from "lucide-react";

import "./Projects.css";

type UnitNode = {
  id: number;
  name: string;
  description: string;
  code: string;
  parent: number | null;
  task_count: number;
  member_count: number;
  children: UnitNode[];
};

type UnitData = Omit<UnitNode, "children">;

function buildTree(units: UnitData[]): UnitNode[] {
  const idSet = new Set(units.map((unit) => unit.id));

  const build = (parentId: number | null): UnitNode[] =>
    units
      .filter((unit) => {
        const unitParent = unit.parent ?? null;
        if (parentId === null) {
          return unitParent === null || !idSet.has(unitParent);
        }
        return unitParent === parentId;
      })
      .map((unit) => ({
        id: unit.id,
        name: unit.name,
        code: unit.code || "",
        description: unit.description || unit.code || "Birim",
        parent: unit.parent ?? null,
        task_count: unit.task_count ?? 0,
        member_count: unit.member_count ?? 0,
        children: build(unit.id),
      }));

  return build(null);
}

function UnitTreeNode({
  node,
  level,
  onNavigate,
  canEditNode,
  canCommentNode,
  showAccessBadge = false,
}: {
  node: UnitNode;
  level: number;
  onNavigate: (id: number) => void;
  canEditNode: (id: number) => boolean;
  canCommentNode?: (id: number) => boolean;
  showAccessBadge?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(
    level === 0
  );

  const hasChildren = node.children.length > 0;
  const isEditable = canEditNode(node.id);
  const canComment = canCommentNode ? canCommentNode(node.id) : isEditable;

  const toggleExpanded = () => {
    if (hasChildren) {
      setIsExpanded((previous) => !previous);
    }
  };

  return (
    <div
      className="tree-node-wrapper"
      style={{
        marginLeft: level > 0 ? "24px" : "0",
      }}
    >
      <div
        className={`tree-node ${
          level === 0 ? "tree-node-root" : ""
        }`}
      >
        <div
          className="tree-node-left"
          onClick={toggleExpanded}
          style={{
            cursor: hasChildren
              ? "pointer"
              : "default",
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="tree-expand-btn"
              onClick={(event) => {
                event.stopPropagation();
                toggleExpanded();
              }}
              aria-label={
                isExpanded
                  ? "Birimi daralt"
                  : "Birimi genişlet"
              }
            >
              {isExpanded ? (
                <ChevronDown size={18} />
              ) : (
                <ArrowRight size={18} />
              )}
            </button>
          ) : (
            <div className="tree-expand-spacer" />
          )}

          <div className="tree-node-icon">
            {level === 0 ? (
              <Layers3 size={20} />
            ) : (
              <FolderOpen size={18} />
            )}
          </div>

          <div className="tree-node-info">
            <div className="tree-node-title-row">
              <h4>{node.name}</h4>
              {showAccessBadge && !isEditable && canComment && (
                <span className="tree-access-pill commentable">
                  <MessageCircle size={11} />
                  Yorum Yetkili
                </span>
              )}
              {showAccessBadge && !isEditable && !canComment && (
                <span className="tree-access-pill readonly">
                  <Lock size={11} />
                  Salt Okunur
                </span>
              )}
              {showAccessBadge && isEditable && level === 0 && (
                <span className="tree-access-pill editable">
                  Üye / Yetkili
                </span>
              )}
            </div>

            {level === 0 && (
              <span>{node.description}</span>
            )}
          </div>
        </div>

        <div className="tree-node-stats">
          <div
            className="tree-stat"
            title="Aktif Görevler"
          >
            <CheckSquare size={15} />
            <span>{node.task_count}</span>
          </div>

          <div
            className="tree-stat"
            title="Üyeler"
          >
            <Users size={15} />
            <span>{node.member_count}</span>
          </div>

          <button
            type="button"
            className={`tree-nav-btn ${!isEditable ? "readonly" : ""}`}
            onClick={() => onNavigate(node.id)}
            title={isEditable ? "Panoya Git" : "Salt Okunur Görüntüle"}
          >
            {isEditable ? "Panoya Git" : "Görüntüle"}
            {isEditable ? <ArrowRight size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="tree-node-children">
          {node.children.map((child) => (
            <UnitTreeNode
              key={child.id}
              node={child}
              level={level + 1}
              onNavigate={onNavigate}
              canEditNode={canEditNode}
              canCommentNode={canCommentNode}
              showAccessBadge={showAccessBadge}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Projects() {
  const navigate = useNavigate();

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: () => authApi.getMe(),
  });

  const {
    data: apiUnits = [],
    isLoading,
  } = useQuery({
    queryKey: ["units", "all"],
    queryFn: () => metadataApi.getUnits("all"),
  });

  const permissions = useMemo(
    () => getPermissions(currentUser ?? null),
    [currentUser]
  );

  const allUnits = useMemo<UnitData[]>(() => {
    return apiUnits.map((unit) => ({
      id: unit.id,
      name: unit.name,
      code: unit.code || "",
      description: unit.description || "",
      parent: unit.parent ?? null,
      task_count: unit.task_count ?? 0,
      member_count: unit.member_count ?? 0,
    }));
  }, [apiUnits]);

  const canWorkInUnit = useMemo(
    () => (unitId: number) =>
      permissions.role === "member"
        ? permissions.canAccessUnit(unitId)
        : permissions.canWriteUnit(unitId),
    [permissions]
  );

  const myUnits = useMemo(
    () => allUnits.filter((unit) => canWorkInUnit(unit.id)),
    [allUnits, canWorkInUnit]
  );

  const myRootNodes = useMemo(() => buildTree(myUnits), [myUnits]);
  const allRootNodes = useMemo(() => buildTree(allUnits), [allUnits]);

  const handleUnitClick = (unitId: number) => {
    navigate(`/projects/${unitId}`);
  };

  return (
    <section className="projects-page">
      <div className="projects-inner">
        <div className="projects-blocks-stack">
          {/* BLOK 1: ÜYE OLUNAN / DÜZENLENEBİLİR DEPARTMANLAR */}
          <div className="projects-block">
            <div className="projects-section-header">
              <div>
                <h2>Düzenleyebildiğim Departmanlar</h2>

                <p>
                  Üye olduğun veya yetkili bulunduğun departmanların
                  panolarına gidip görev ekleyip düzenleyebilirsin.
                </p>
              </div>

              <div className="projects-header-actions">
                {currentUser?.role === "captain" && (
                  <button
                    type="button"
                    className="projects-manage-btn"
                    onClick={() => navigate("/settings?tab=units")}
                  >
                    <Building2 size={15} />
                    Birimleri Yönet / Ekle
                  </button>
                )}

                <span className="projects-team-count">
                  {myUnits.length} Birim
                </span>
              </div>
            </div>

            <div className="tree-view-container">
              {isLoading && myRootNodes.length === 0 && (
                <p style={{ color: "var(--text-muted)" }}>
                  Organizasyon yükleniyor...
                </p>
              )}

              {!isLoading && myRootNodes.length === 0 && (
                <p style={{ color: "var(--text-muted)" }}>
                  Henüz üye olduğunuz bir departman atanmamış. Tüm
                  departmanları aşağıdaki listeden görüntüleyebilirsiniz.
                </p>
              )}

              {myRootNodes.map((node) => (
                <UnitTreeNode
                  key={`my-${node.id}`}
                  node={node}
                  level={0}
                  onNavigate={handleUnitClick}
                  canEditNode={canWorkInUnit}
                  canCommentNode={(id) => permissions.canCommentUnit(id)}
                />
              ))}
            </div>
          </div>

          {/* BLOK 2: TÜM DEPARTMANLAR (SALT OKUNUR GÖRÜNÜM) */}
          <div className="projects-block">
            <div className="projects-section-header">
              <div>
                <h2>Tüm Departmanlar</h2>

                <p>
                  Takımdaki diğer tüm departmanları ve görev panolarını
                  salt okunur olarak inceleyebilirsiniz.
                </p>
              </div>

              <span className="projects-team-count">
                {allRootNodes.length} Ana Departman
              </span>
            </div>

            <div className="tree-view-container">
              {isLoading && allRootNodes.length === 0 && (
                <p style={{ color: "var(--text-muted)" }}>
                  Tüm departmanlar yükleniyor...
                </p>
              )}

              {!isLoading && allRootNodes.length === 0 && (
                <p style={{ color: "var(--text-muted)" }}>
                  Henüz departman bulunamadı.
                </p>
              )}

              {allRootNodes.map((node) => (
                <UnitTreeNode
                  key={`all-${node.id}`}
                  node={node}
                  level={0}
                  onNavigate={handleUnitClick}
                  canEditNode={canWorkInUnit}
                  canCommentNode={(id) => permissions.canCommentUnit(id)}
                  showAccessBadge
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
