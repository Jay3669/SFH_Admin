import { Utensils } from "lucide-react";
import { AppTooltip } from "../../components/common/Tooltip/AppTooltip";
import { Icon } from "../../components/common/Icon/Icon";
import type { MenuItem, Recipe } from "./production.types";

type MenuItemsCatalogProps = {
    items: MenuItem[];
    recipes: Recipe[];
    emptyMessage: string;
    canManage: boolean;
    saving: boolean;
    onEdit: (item: MenuItem) => void;
    onToggle: (item: MenuItem) => void;
    onDelete: (item: MenuItem) => void;
};

const moneyText = (value: number | string) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(Number(value));

export default function MenuItemsCatalog({
    items,
    recipes,
    emptyMessage,
    canManage,
    saving,
    onEdit,
    onToggle,
    onDelete,
}: MenuItemsCatalogProps) {
    return (
        <div className="menu-group-grid">
            {items.map((item) => {
                const hasRecipe = recipes.some((recipe) => recipe.menuItem?.id === item.id);

                return (
                    <article className="menu-group-card" key={item.id}>
                        <span className="menu-group-card-media">
                            {item.imageUrl ? (
                                <img
                                    src={item.imageUrl}
                                    alt=""
                                    onError={(event) => {
                                        event.currentTarget.hidden = true;
                                    }}
                                />
                            ) : (
                                <Utensils aria-hidden="true" size={34} />
                            )}
                        </span>
                        <span className="menu-group-card-body">
                            <span className="menu-group-card-meta">
                                <span className="menu-group-category">{item.category}</span>
                                {item.isVegetarian !== undefined && (
                                    <span className="menu-group-diet">
                                        <img
                                            src={item.isVegetarian ? "/images/veg.png" : "/images/nonveg.png"}
                                            alt={item.isVegetarian ? "Vegetarian" : "Non-vegetarian"}
                                        />
                                    </span>
                                )}
                            </span>
                            <span className="menu-group-card-title">{item.name}</span>
                            <span className="menu-group-card-description">
                                {item.description || (item.fulfillmentType === "stock"
                                    ? "Stock-backed menu item."
                                    : "Prepared menu item.")}
                            </span>
                            <span className="menu-group-card-footer">
                                <span>
                                    {item.isActive ? "Available" : "Inactive"}
                                    {item.fulfillmentType === "prepared"
                                        ? ` · ${hasRecipe ? "Recipe linked" : "Recipe needed"}`
                                        : " · Stock-backed"}
                                </span>
                                <strong>{moneyText(item.price)}</strong>
                            </span>
                            {canManage && (
                                <div className="menu-management-actions">
                                    <AppTooltip title={`Edit ${item.name}`}>
                                        <button
                                            type="button"
                                            aria-label={`Edit ${item.name}`}
                                            onClick={() => onEdit(item)}
                                            disabled={saving}
                                        >
                                            <Icon name="edit" size={14} />
                                        </button>
                                    </AppTooltip>
                                    <AppTooltip title={item.isActive ? "Deactivate menu item" : "Activate menu item"}>
                                        <button
                                            type="button"
                                            aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${item.name}`}
                                            aria-pressed={item.isActive}
                                            onClick={() => onToggle(item)}
                                            disabled={saving}
                                        >
                                            <Icon name={item.isActive ? "deactivate" : "activate"} size={14} />
                                        </button>
                                    </AppTooltip>
                                    <AppTooltip title={`Delete ${item.name}`}>
                                        <button
                                            className="menu-management-danger"
                                            type="button"
                                            aria-label={`Delete ${item.name}`}
                                            onClick={() => onDelete(item)}
                                            disabled={saving}
                                        >
                                            <Icon name="delete" size={14} />
                                        </button>
                                    </AppTooltip>
                                </div>
                            )}
                        </span>
                    </article>
                );
            })}
            {items.length === 0 && (
                <div className="production-empty production-menu-empty menu-group-empty">
                    {emptyMessage}
                </div>
            )}
        </div>
    );
}
